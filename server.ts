import { validateRegistration, type RegistrationErrors } from './shared/registration';
import { needsReceipt, recordReceipt, type ReceiptState } from './shared/receipts';
import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import 'dotenv/config';
import { Buffer } from 'node:buffer';
import { createHmac, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { loadSnapshot, saveSnapshot } from './storage.ts';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const frontendOrigins = new Set(
  (process.env.FRONTEND_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean)
    .map((value) => {
      const url = new URL(value);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new Error('FRONTEND_ORIGINS chỉ chấp nhận URL HTTP hoặc HTTPS');
      }
      return url.origin;
    }),
);
const crossOriginMethods = ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS'];
const crossOriginHeaders = ['Authorization', 'Content-Type'];

function allowsOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || frontendOrigins.has(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const io = new SocketIOServer(server, {
  pingInterval: 10000,
  pingTimeout: 5000,
  cors: { origin: [...frontendOrigins], methods: crossOriginMethods, allowedHeaders: crossOriginHeaders },
  allowRequest: (request, callback) => {
    callback(null, allowsOrigin(request.headers.origin, request.headers.host));
  },
});

app.use(['/api', '/uploads'], (req, res, next) => {
  const origin = req.get('Origin');
  res.vary('Origin');
  if (!origin) return next();
  if (!allowsOrigin(origin, req.get('Host'))) {
    return res.status(403).json({ error: 'Tên miền frontend chưa được phép truy cập' });
  }
  if (frontendOrigins.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Methods', crossOriginMethods.join(', '));
    res.set('Access-Control-Allow-Headers', crossOriginHeaders.join(', '));
    if (req.method === 'OPTIONS') return res.status(204).end();
  }
  return next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Ensure uploads folder exists
const uploadsDir = path.resolve(process.env.CHAT_UPLOAD_DIR?.trim() || path.join(__dirname, 'uploads'));
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir, {
  setHeaders(res, filename) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    if (!inlineUploadExtensions.has(path.extname(filename))) res.setHeader('Content-Disposition', 'attachment');
  },
}));

// Multer storage for uploaded files and audio voice notes
const uploadExtensions: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'audio/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};
const inlineUploadExtensions = new Set(['.png', '.jpg', '.gif', '.webp', '.mp4', '.webm', '.mp3', '.m4a', '.ogg', '.wav']);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    cb(null, randomUUID() + uploadExtensions[file.mimetype]);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, Object.hasOwn(uploadExtensions, file.mimetype)),
});

// ==========================================
// In-Memory Database (Seeded with HUST Data)
// ==========================================

interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  mssv?: string;
  faculty?: string;
  bio?: string;
  status: 'online' | 'away' | 'busy' | 'offline';
  statusMessage?: string;
  lastSeen?: string;
  role?: 'student' | 'lecturer' | 'admin';
}

interface Attachment {
  id: string;
  name: string;
  url: string;
  size: number;
  type: 'image' | 'video' | 'audio' | 'document' | 'file';
  mimeType: string;
}

interface Reaction {
  emoji: string;
  userId: string;
  userName: string;
}

interface Message extends ReceiptState {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  content: string;
  type: 'text' | 'image' | 'file' | 'audio' | 'call_log' | 'system';
  attachments?: Attachment[];
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
  };
  reactions?: Reaction[];
  isPinned?: boolean;
  isEdited?: boolean;
  createdAt: string;
  clientId?: string;
}

interface ConversationMember {
  userId: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
}

interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  avatar?: string;
  description?: string;
  createdBy: string;
  members: ConversationMember[];
  isPinned?: boolean;
  isMuted?: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CallRecord {
  id: string;
  conversationId: string;
  callerId: string;
  receiverId?: string;
  type: 'audio' | 'video';
  status: 'completed' | 'missed' | 'rejected';
  duration: number; // in seconds
  createdAt: string;
}

// Initial HUST Users
let users: User[] = [
  {
    id: 'user-1',
    name: 'Minh Hải',
    email: 'minhhaiit1k68@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    mssv: '20235678',
    faculty: 'Trường CNTT & TT (SoICT)',
    bio: 'K68 CNTT Việt-Nhật HUST. Đam mê WebRTC, Hệ thống phân tán & AI.',
    status: 'online',
    statusMessage: 'Đang làm bài tập lớn Mạng máy tính 💻',
    role: 'student',
  },
  {
    id: 'user-2',
    name: 'Thu Trang',
    email: 'trang.nt221456@sis.hust.edu.vn',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    mssv: '20221456',
    faculty: 'Khoa Kỹ thuật Y sinh (BME)',
    bio: 'K67 Kỹ thuật Y sinh. Cùng trao đổi tài liệu nghiên cứu nha!',
    status: 'online',
    statusMessage: 'Thực hành tại Lab C9 🔬',
    role: 'student',
  },
  {
    id: 'user-3',
    name: 'Đức Anh',
    email: 'anh.nd233112@sis.hust.edu.vn',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    mssv: '20233112',
    faculty: 'Trường Điện - Điện tử (SEEE)',
    bio: 'K68 Điện tử Viễn thông. Thích vi điều khiển IoT và lập trình nhúng.',
    status: 'away',
    statusMessage: 'Vừa lên thư viện Tạ Quang Bửu',
    role: 'student',
  },
  {
    id: 'user-4',
    name: 'Lê Hoàng',
    email: 'hoang.lv214980@sis.hust.edu.vn',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    mssv: '20214980',
    faculty: 'Trường Cơ khí (SME)',
    bio: 'K66 Kỹ thuật Cơ điện tử. Trưởng nhóm Robocon Bách Khoa.',
    status: 'busy',
    statusMessage: 'Đang gia công tại xưởng C1 ⚙️',
    role: 'student',
  },
  {
    id: 'user-5',
    name: 'PGS. TS. Nguyễn Văn Dũng',
    email: 'dung.nv@hust.edu.vn',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
    mssv: 'GV-201088',
    faculty: 'Trường CNTT & TT (SoICT)',
    bio: 'Giảng viên Bộ môn Hệ thống máy tính & Truyền thông dữ liệu.',
    status: 'online',
    statusMessage: 'Tiếp sinh viên tại phòng 402 - B1',
    role: 'lecturer',
  },
];

// Initial Conversations
let conversations: Conversation[] = [
  {
    id: 'conv-group-1',
    type: 'group',
    name: 'K68 - Lập trình Mạng & Phân tán',
    avatar: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=150&auto=format&fit=crop&q=80',
    description: 'Nhóm thảo luận học tập học phần IT4060 - Học kỳ 2024.2 Bách Khoa',
    createdBy: 'user-1',
    members: [
      { userId: 'user-1', role: 'owner', joinedAt: new Date(Date.now() - 86400000 * 5).toISOString() },
      { userId: 'user-2', role: 'admin', joinedAt: new Date(Date.now() - 86400000 * 5).toISOString() },
      { userId: 'user-3', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 4).toISOString() },
      { userId: 'user-4', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 4).toISOString() },
      { userId: 'user-5', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 3).toISOString() },
    ],
    isPinned: true,
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
  },
  {
    id: 'conv-direct-1',
    type: 'direct',
    name: 'Thu Trang',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    createdBy: 'user-1',
    members: [
      { userId: 'user-1', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 3).toISOString() },
      { userId: 'user-2', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 3).toISOString() },
    ],
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  {
    id: 'conv-direct-2',
    type: 'direct',
    name: 'PGS. TS. Nguyễn Văn Dũng',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
    createdBy: 'user-5',
    members: [
      { userId: 'user-1', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 2).toISOString() },
      { userId: 'user-5', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 2).toISOString() },
    ],
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
  },
  {
    id: 'conv-group-2',
    type: 'group',
    name: 'Robocon & Nghiên cứu HUST 🤖',
    avatar: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=150&auto=format&fit=crop&q=80',
    description: 'Đội tuyển công nghệ sáng tạo Bách Khoa',
    createdBy: 'user-4',
    members: [
      { userId: 'user-1', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 10).toISOString() },
      { userId: 'user-3', role: 'member', joinedAt: new Date(Date.now() - 86400000 * 10).toISOString() },
      { userId: 'user-4', role: 'owner', joinedAt: new Date(Date.now() - 86400000 * 10).toISOString() },
    ],
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
];

// Initial Messages
let messages: Message[] = [
  // Messages in K68 Group
  {
    id: 'msg-g1-1',
    conversationId: 'conv-group-1',
    senderId: 'user-5',
    senderName: 'PGS. TS. Nguyễn Văn Dũng',
    senderAvatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
    content: 'Chào các em sinh viên K68! Đề cương bài tập lớn và tài liệu WebRTC đã được cập nhật. Hạn nộp báo cáo tiến độ tuần 10 nhé.',
    type: 'text',
    isPinned: true,
    reactions: [
      { emoji: '❤️', userId: 'user-1', userName: 'Minh Hải' },
      { emoji: '👍', userId: 'user-2', userName: 'Thu Trang' },
      { emoji: '🔥', userId: 'user-3', userName: 'Đức Anh' },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    status: 'read',
  },
  {
    id: 'msg-g1-2',
    conversationId: 'conv-group-1',
    senderId: 'user-1',
    senderName: 'Minh Hải',
    senderAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    content: 'Thầy cho chúng em hỏi về cấu hình STUN/TURN server khi triển khai qua Docker VPS được không ạ?',
    type: 'text',
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    status: 'read',
  },
  {
    id: 'msg-g1-3',
    conversationId: 'conv-group-1',
    senderId: 'user-2',
    senderName: 'Thu Trang',
    senderAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    content: 'Nhóm mình vừa chạy thử WebRTC gọi video 1-1 trên HustMess cực kỳ mượt mà luôn, trễ chỉ dưới 40ms!',
    type: 'text',
    reactions: [{ emoji: '🎉', userId: 'user-1', userName: 'Minh Hải' }],
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    status: 'read',
  },
  {
    id: 'msg-g1-4',
    conversationId: 'conv-group-1',
    senderId: 'user-3',
    senderName: 'Đức Anh',
    senderAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    content: 'Tối nay 20h cả nhóm họp trực tuyến qua phòng họp video HustMess để chốt slide thuyết trình nhé mọi người! 🚀',
    type: 'text',
    createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    status: 'read',
  },

  // Messages in Direct Chat with Thu Trang
  {
    id: 'msg-d1-1',
    conversationId: 'conv-direct-1',
    senderId: 'user-2',
    senderName: 'Thu Trang',
    senderAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    content: 'Hải ơi, cậu xem giúp tớ phần mô hình thuật toán xử lý tín hiệu ECG này với nhé!',
    type: 'text',
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    status: 'read',
  },
  {
    id: 'msg-d1-2',
    conversationId: 'conv-direct-1',
    senderId: 'user-1',
    senderName: 'Minh Hải',
    senderAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    content: 'Oke Trang, gửi tớ file qua đây luôn nhé. Hoặc gọi video call chia sẻ màn hình xem trực tiếp luôn cho tiện!',
    type: 'text',
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    status: 'read',
  },
  {
    id: 'msg-d1-3',
    conversationId: 'conv-direct-1',
    senderId: 'user-2',
    senderName: 'Thu Trang',
    senderAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    content: 'Tuyệt vời, tớ gọi video call ngay nhé!',
    type: 'text',
    reactions: [{ emoji: '❤️', userId: 'user-1', userName: 'Minh Hải' }],
    createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    status: 'read',
  },

  // Messages with PGS. TS. Dũng
  {
    id: 'msg-d2-1',
    conversationId: 'conv-direct-2',
    senderId: 'user-5',
    senderName: 'PGS. TS. Nguyễn Văn Dũng',
    senderAvatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
    content: 'Thầy đã xem qua bản thiết kế kiến trúc hệ thống HustMess của em. Ý tưởng sử dụng WebRTC kết hợp Socket.IO signaling rất chuẩn xác. Chúc em hoàn thành xuất sắc!',
    type: 'text',
    createdAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    status: 'read',
  },
];

// Call History
let callRecords: CallRecord[] = [
  {
    id: 'call-1',
    conversationId: 'conv-direct-1',
    callerId: 'user-2',
    receiverId: 'user-1',
    type: 'video',
    status: 'completed',
    duration: 345, // 5m45s
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'call-2',
    conversationId: 'conv-direct-1',
    callerId: 'user-1',
    receiverId: 'user-2',
    type: 'audio',
    status: 'completed',
    duration: 120,
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
];

let passwordHashes: Record<string, string> = {};
const userSockets = new Map<string, Set<string>>();
const attachmentsById = new Map<string, { ownerId: string; attachment: Attachment }>();

function emitToUsers(userIds: string[], event: string, payload: unknown) {
  const sockets = userIds.flatMap((id) => [...(userSockets.get(id) ?? [])]);
  if (sockets.length) io.to(sockets).emit(event, payload);
}

function isMember(conversation: Conversation | undefined, userId: string) {
  return conversation?.members.some((member) => member.userId === userId) ?? false;
}

function saveState(state: Partial<{
  users: User[];
  conversations: Conversation[];
  messages: Message[];
  passwordHashes: Record<string, string>;
  callRecords: CallRecord[];
}>) {
  saveSnapshot({ users, conversations, messages, passwordHashes, callRecords, ...state });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Current authenticated user
function requireAuth(req: Request, res: Response, next: NextFunction){
  const authorization = req.get('Authorization');
  if(!authorization?.startsWith('Bearer ')){
    return res.status(401).json({ error: 'Cần phải đăng nhập' });
  }
  // lấy khoá
  const secret = process.env.JWT_SECRET;
  if(!secret){
    return res.status(500).json({ error: 'server chưa có JWT_SECRET' });
  }
  // tách token
  const token = authorization.slice('Bearer '.length).trim();
  // xác minh token để lấy ID
  try {
    const payload = jwt.verify(token, secret, {algorithms: ['HS256']});
    if(typeof payload === 'string' || typeof payload.sub !== 'string'){
      return res.status(401).json({ error: 'Token không hợp lệ' });
    }
    // khi đăng nhập đã kí sub: user.id nên payload.sub là ID người dùng
    const user = users.find((u) => u.id === payload.sub);
    if(!user){
      return res.status(401).json({ error: 'Tài khoản không còn tồn tại' });
    }
    res.locals.user = user;
    next(); // chạy tiếp hàm xử lí api/auth/me
  }catch{
    return res.status(401).json({ error: 'Token không hợp lệ hoặc đã hết hạn' });
  }
}
app.get('/api/rtc-config', requireAuth, (_req, res) => {
  const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  const turnUrls = process.env.TURN_URLS?.split(',').map((url) => url.trim())
    .filter((url) => /^turns?:[^\s]+$/i.test(url)) ?? [];
  const secret = process.env.TURN_SHARED_SECRET;
  if (turnUrls.length && secret) {
    const username = Math.floor(Date.now() / 1000 + 3600) + ':' + res.locals.user.id;
    iceServers.push({ urls: turnUrls, username, credential: createHmac('sha1', secret).update(username).digest('base64') });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ iceServers });
});

app.get('/api/auth/me', requireAuth, (_req: Request, res: Response) => {
  return res.json({ success: true, user: res.locals.user });
});

// Login
app.post('/api/auth/login', async (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};
  if(typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72){
    return res.status(400).json({ error: "Email hoặc mật khẩu không hợp lệ" });
  }
  const secret = process.env.JWT_SECRET;
  if(!secret){
    return res.status(500).json({ error: "server chưa có JWT_SECRET" });
  }
  const cleanEmail = email.trim().toLowerCase();
  const user = users.find((u) => u.email.trim().toLowerCase() === cleanEmail);
  const hash = user ? passwordHashes[user.id] : undefined;
  try {
    if(!user || !hash || !(await bcrypt.compare(password, hash))){
      return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' });
    }
    const token = jwt.sign({ sub: user.id}, secret, {expiresIn: '1h'});
    return res.json({ success: true, user, token});

  }catch(error){
    console.error('Lỗi đăng nhập', error);
    res.status(500).json({error: 'Không xử lí được yêu cầu đăng nhập' });
  }
});

// Register: Bắt buộc phải có Tên và ID (MSSV)
app.post('/api/auth/register', async (req: Request, res: Response) => {
  const { values, errors } = validateRegistration(req.body ?? {});
  if (Object.keys(errors).length) {
    return res.status(400).json({ error: 'Thông tin đăng ký không hợp lệ', fieldErrors: errors });
  }
  const { name, email, mssv, password } = values;

  try {
    const hash = await bcrypt.hash(password, 12);

    // Kiểm tra lại dữ liệu hiện hành sau bước băm bất đồng bộ.
    const conflicts: RegistrationErrors = {};
    if (users.some((user) => user.email.trim().toLowerCase() === email)) conflicts.email = 'emailInUse';
    if (users.some((user) => user.mssv === mssv)) conflicts.mssv = 'mssvInUse';
    if (Object.keys(conflicts).length) {
      return res.status(409).json({ error: 'Email hoặc MSSV đã được dùng', fieldErrors: conflicts });
    }

    const user: User = {
      id: randomUUID(),
      name,
      email,
      mssv,
      avatar: '',
      status: 'offline',
      role: 'student',
    };

    const nextUsers = [...users, user];
    const nextHashes = { ...passwordHashes, [user.id]: hash };

    saveState({
      users: nextUsers,
      conversations,
      messages,
      passwordHashes: nextHashes,
    });

    users = nextUsers;
    passwordHashes = nextHashes;
    emitToUsers([...userSockets.keys()], 'user:registered', user);

    return res.status(201).json({ success: true, user });
  } catch (error) {
    console.error('Lỗi đăng ký:', error);
    return res.status(500).json({ error: 'Không lưu được tài khoản' });
  }
});

// Get all users
app.get('/api/users', requireAuth, (_req: Request, res: Response) => {
  res.json({ success: true, users });
});

// Update profile
app.put('/api/users/profile', requireAuth, (req: Request, res: Response) => {
  const { name, bio, statusMessage, status, faculty } = req.body;
  const loggnedInUser: User = res.locals.user;
  const userIndex = users.findIndex((u) => u.id === loggnedInUser.id);
  if (userIndex !== -1) {
    const updatedUser: User = {
      ...users[userIndex],
      name: name ?? users[userIndex].name,
      bio: bio ?? users[userIndex].bio,
      statusMessage: statusMessage ?? users[userIndex].statusMessage,
      status: status ?? users[userIndex].status,
      faculty: faculty ?? users[userIndex].faculty,
    }
    const nextUsers = users.map((user, index) =>
      index === userIndex ? updatedUser : user
    );
    try {
      saveState({ users: nextUsers, conversations, messages, passwordHashes });
    } catch(error){
      console.error('Không lưu được snapshot', error);
      return res.status(500).json({ error: 'Không lưu được hồ sơ'});
    }
    users[userIndex] = updatedUser;
    io.emit('presence:update', { userId: users[userIndex].id, status: users[userIndex].status });
    return res.json({ success: true, user: users[userIndex] });
  }
  res.status(404).json({ error: 'User not found' });
});

// Get conversations for current user
app.get('/api/conversations', requireAuth, (_req: Request, res: Response) => {
  const userId = res.locals.user.id;
  const userConvs = conversations.filter((c) => c.members.some((m) => m.userId === userId));

  // Attach last message and dynamic name for direct chats
  const results = userConvs.map((conv) => {
    const convMsgs = messages.filter((m) => m.conversationId === conv.id);
    const lastMsg = convMsgs[convMsgs.length - 1];

    let displayName = conv.name;
    let displayAvatar = conv.avatar;
    let otherUser: User | undefined;

    if (conv.type === 'direct') {
      const otherMember = conv.members.find((m) => m.userId !== userId);
      if (otherMember) {
        otherUser = users.find((u) => u.id === otherMember.userId);
        if (otherUser) {
          displayName = otherUser.name;
          displayAvatar = otherUser.avatar;
        }
      }
    }

    return {
      ...conv,
      name: displayName,
      avatar: displayAvatar,
      lastMessage: lastMsg,
      otherUser,
      unreadCount: convMsgs.filter((m) => needsReceipt(m, userId, 'read')).length,
    };
  });

  res.json({ success: true, conversations: results });
});

// Create new direct conversation or get existing
app.post('/api/conversations/direct', requireAuth, (req: Request, res: Response) => {
  const { targetUserId } = req.body ?? {};
  const myUserId = res.locals.user.id;

  if (!targetUserId || targetUserId === myUserId) {
    return res.status(400).json({ error: 'Invalid target user' });
  }
  // Reuse the existing direct conversation for this pair.
  const existing = conversations.find(
    (c) =>
      c.type === 'direct' &&
      c.members.some((m) => m.userId === myUserId) &&
      c.members.some((m) => m.userId === targetUserId)
  );

  if (existing) {
    return res.json({ success: true, conversation: existing });
  }

  const targetUser = users.find((u) => u.id === targetUserId);
  if(!targetUser){
    return res.status(404).json({ error: 'Người dùng không tồn tại' });
  }
  const newConv: Conversation = {
    id: `conv-direct-${randomUUID()}`,
    type: 'direct',
    name: targetUser.name,
    avatar: targetUser.avatar,
    createdBy: myUserId,
    members: [
      { userId: myUserId, role: 'member', joinedAt: new Date().toISOString() },
      { userId: targetUserId, role: 'member', joinedAt: new Date().toISOString() },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const nextConversations = [newConv, ...conversations];
  try {
    saveState({ conversations: nextConversations });
  } catch (error) {
    console.error('Không lưu được phòng chat', error);
    return res.status(500).json({ error: 'Không lưu được phòng chat' });
  }
  conversations = nextConversations;
  emitToUsers(newConv.members.map((member) => member.userId), 'conversation:new', newConv);
  return res.json({ success: true, conversation: newConv });
});

// Create group conversation
app.post('/api/conversations/group', requireAuth, (req: Request, res: Response) => {
  const { name, description, memberIds } = req.body ?? {};
  const myUserId: string = res.locals.user.id;
  if(typeof name !== 'string' || !name.trim()){
    return res.status(400).json({ error: 'Tên nhóm không được để trống' });
  }
  if(description !== undefined && typeof description !== 'string'){
    return res.status(400).json({ error: 'Mô tả nhóm phải là văn bản' });
  }
  if(!Array.isArray(memberIds) || memberIds.some((id) => typeof id !== 'string' || !id.trim())){
    return res.status(400).json({ error: 'memberIds phải là danh sách ID của người dùng' });
  }

  const allMemberIds = [...new Set<string>([myUserId, ...memberIds])];
  if(allMemberIds.length < 2){
    return res.status(400).json({ error: 'Hãy chọn ít nhất 1 người khác' });
  }
  if(allMemberIds.some((id) => !users.some((user) => user.id === id))){
    return res.status(404).json({ error: 'Trong danh sách có thành viên không tồn tại' });
  }
  const newGroup: Conversation = {
    id: `conv-group-${randomUUID()}`,
    type: 'group',
    name: name.trim(),
    description: description || 'Nhóm thảo luận học tập & nghiên cứu',
    avatar: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=150&auto=format&fit=crop&q=80',
    createdBy: myUserId,
    members: allMemberIds.map((id) => ({
      userId: id,
      role: id === myUserId ? 'owner' : 'member',
      joinedAt: new Date().toISOString(),
    })),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Add initial system message
  const creator = users.find((u) => u.id === myUserId);
  const welcomeMsg: Message = {
    id: `msg-${Date.now()}`,
    conversationId: newGroup.id,
    senderId: 'system',
    senderName: 'HustMess Bot',
    senderAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    content: `${creator?.name || 'Thành viên'} đã tạo nhóm "${newGroup.name}". Chúc mọi người học tập và trao đổi hiệu quả!`,
    type: 'system',
    createdAt: new Date().toISOString(),
  };
  const nextConversations = [newGroup, ...conversations];
  const nextMessages = [...messages, welcomeMsg];
  try{
    saveState({
      users,
      conversations: nextConversations,
      messages: nextMessages,
      passwordHashes
    });
  }catch(error){
    console.error('Không lưu được nhóm');
    return res.status(500).json({ error: 'Không lưu được nhóm' });
  }
  conversations = nextConversations;
  messages = nextMessages;
  for(const memberId of allMemberIds){
    const socketIds = userSockets.get(memberId);
    if(socketIds?.size){
      io.to([...socketIds]).emit('conversation:new', newGroup);
    }
  }
  return res.json({ success: true, conversation: newGroup });
});
function requireGroupOwner(req: Request, res: Response, next: NextFunction){
  const group = conversations.find((room) => room.id === req.params.id && room.type === 'group');
  if(!group){
    return res.status(404).json({ error: 'Không tìm thấy nhóm'});
  }
  const currentUser: User = res.locals.user;
  const isOwner = group.members.some((member) => member.userId === currentUser.id && member.role === 'owner');
  if(!isOwner){
    return res.status(403).json({ error: 'Chỉ chủ nhóm có quyền quản lý thành viên' });
  }
  res.locals.group = group;
  next()
}
// hàm dùng chung cho cả thêm và xoá, ghi snapshot trước khi cập nhật bộ nhớ
function saveGroupMembers(group: Conversation, members: ConversationMember[]){
  const updatedGroup: Conversation = {...group, members, updatedAt: new Date().toISOString(),};
  const nextConversations = conversations.map((room) => room.id === group.id ? updatedGroup : room);
  saveState({ conversations: nextConversations });
  conversations = nextConversations;
  return updatedGroup;
}
app.post('/api/conversations/:id/members', requireAuth, requireGroupOwner, (req: Request, res: Response) => {
  const { userId } = req.body ?? {};
  if(typeof userId !== 'string' || !userId.trim()){
    return res.status(400).json({ error: 'ID người dùng không hợp lệ' });
  }
  const targetUser = users.find((user) => user.id === userId.trim());
  if(!targetUser){
    return res.status(404).json({ error: 'Người dùng không tồn tại' });
  }
  const group: Conversation = res.locals.group;
  if(group.members.some((member) => member.userId === targetUser.id)){
    return res.json({ success: true, conversation: group });
  }
  let updatedGroup: Conversation;
  try {
    updatedGroup = saveGroupMembers(group, [...group.members, { userId: targetUser.id, role: 'member', joinedAt: new Date().toISOString() },]);
  } catch(error){
    console.error('Không lưu được thành viên mới', error);
    return res.status(500).json({ error: "Không lưu được thay đổi của nhóm" });
  }
  const socketIds = userSockets.get(targetUser.id);
  if(socketIds?.size){
    io.to([...socketIds]).emit('conversation:new', updatedGroup);
  }
  emitToUsers(updatedGroup.members.map((member) => member.userId), 'conversation:changed', { conversationId: group.id });
  return res.json({ success: true, conversation: updatedGroup });
});

app.delete('/api/conversations/:id/members/:memberId', requireAuth, requireGroupOwner, (req: Request, res: Response) => {
  const group: Conversation = res.locals.group;
  const { memberId } = req.params;
  const memberToRemove = group.members.find((member) => member.userId === memberId);
  if(!memberToRemove){
    return res.status(404).json({ error: 'Người này không có trong nhóm' });
  }
  if(memberToRemove.role === 'owner'){
    return res.status(400).json({ error: 'Không thể xoá chủ nhóm' });
  }
  let updatedGroup : Conversation;
  try {
    const remainingMembers = group.members.filter((member) => member.userId !== memberId);
    updatedGroup = saveGroupMembers(group, remainingMembers);
  }catch(error){
    console.error('Không lưu được thay đổi sau khi xoá thành viên', error);
    return res.status(500).json({ error: 'Không lưu được thay đổi của nhóm' });
  }
  const socketIds = userSockets.get(memberId);
  if(socketIds?.size){
    const connections = io.in([...socketIds]);
    // đưa các tab đang mở của group.id ra khỏi phòng để ngừng nhận tin mới
    connections.socketsLeave([group.id, 'room:' + group.id]);
    connections.emit('conversation:removed', {conversationId: group.id});
  }
  emitToUsers(updatedGroup.members.map((member) => member.userId), 'conversation:changed', { conversationId: group.id });
  return res.json({success: true, conversation: updatedGroup});
});
// Get messages of a conversation
app.get('/api/conversations/:id/messages', requireAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = res.locals.user.id;

  const conversation = conversations.find((c) => c.id === id);
  if(!conversation){
    return res.status(404).json({ error: 'Phòng không tồn tại' });
  }
  const isMember = conversation.members.some((m) => m.userId === userId);
  if(!isMember){
    return res.status(403).json({ error: 'Bạn không phải thành viên của phòng chat' });
  }
  const {limit: rawLimit, before} = req.query;
  let limit = 20;
  if(rawLimit !== undefined){
    if(typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit)){
      return res.status(400).json({ error: 'limit phải là số nguyên' });
    }
    limit = Number(rawLimit);
    if(limit < 1 || limit > 50){
      return res.status(400).json({ error: 'limit nằm trong khoảng từ 1 đến 50' });
    }
  }
  const convMsgs = messages.filter((m) => m.conversationId === id);
  let end = convMsgs.length;
  if(before !== undefined){
    if(typeof before !== 'string'){
      return res.status(400).json({ error: 'before phải là ID tin nhắn' });
    }
    end = convMsgs.findIndex((m) => m.id === before);
    if(end === -1){
      return res.status(400).json({ error: 'Không tìm thấy mốc tin nhắn trong phòng' });
    }
  }
  const start = Math.max(0, end - limit);
  const page = convMsgs.slice(start, end);
  return res.json({ success: true, messages: page, nextBefore: start > 0 ? page[0].id : null,  });
});

// Send message
app.post('/api/conversations/:id/messages', requireAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const { content, type, attachments: inputAttachments, replyTo, clientId } = req.body ?? {};
  const sender: User = res.locals.user;
  // tìm id phòng
  const conversation = conversations.find((c) => c.id === id);
  if (!conversation) {
    return res.status(404).json({ error: 'Phòng không tồn tại' });
  }
  // kiểm tra token hiện tại có nằm trong phòng không
  const isMember = conversation.members.some((m) => m.userId === sender.id);
  if (!isMember) {
    return res.status(403).json({ error: 'Bạn không phải thành viên của phòng' });
  }

  const messageType = type ?? 'text';
  if (!['text', 'image', 'file', 'audio'].includes(messageType)) {
    return res.status(400).json({ error: 'Loại tin nhắn không hợp lệ' });
  }

  const text = typeof content === 'string' ? content : '';
  if (messageType === 'text' && !text.trim()) {
    return res.status(400).json({ error: 'Tin nhắn không được để trống' });
  }

  const attachments = Array.isArray(inputAttachments) && inputAttachments.length <= 5
    ? inputAttachments.map((item) => attachmentsById.get(item?.id))
    : [];
  if (messageType !== 'text' && (!attachments.length || attachments.some((item) =>
    !item || item.ownerId !== sender.id || (messageType !== 'file' && item.attachment.type !== messageType)
  ))) {
    return res.status(400).json({ error: 'Tệp đính kèm không hợp lệ' });
  }

  const replyMessage = messages.find((message) => message.id === replyTo?.id && message.conversationId === id);
  const newMsg: Message = {
    id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    conversationId: id,
    clientId: typeof clientId === 'string' && /^temp-[a-z0-9-]{1,80}$/.test(clientId) ? clientId : undefined,
    senderId: sender.id,
    senderName: sender.name,
    senderAvatar: sender.avatar,
    content: text,
    type: messageType,
    attachments: messageType === 'text' ? undefined : attachments.map((item) => item!.attachment),
    replyTo: replyMessage && { id: replyMessage.id, senderName: replyMessage.senderName, content: replyMessage.content },
    createdAt: new Date().toISOString(),
    status: 'sent',
  };
  const nextMessages = [...messages, newMsg];
  const nextConversations = conversations.map((room) => room.id === id ? {...room, updatedAt: newMsg.createdAt} : room);
  try{
    saveState({users, conversations: nextConversations, messages: nextMessages, passwordHashes});
  }catch(error){
    console.error('Không lưu được tin nhắn', error);
    return res.status(500).json({ error: 'Không lưu được tin nhắn' });
  }
  messages = nextMessages;
  conversations = nextConversations;
  io.to(id).emit('message:new', newMsg);
  emitToUsers(conversation.members.map((member) => member.userId), 'conversation:updated', {
    conversationId: id,
    lastMessage: newMsg,
  });

  return res.json({ success: true, message: newMsg });
});

function requireMessageMember(req: Request, res: Response, next: NextFunction) {
  const message = messages.find((item) => item.id === req.params.id);
  if (!message) return res.status(404).json({ error: 'Không tìm thấy tin nhắn' });
  const conversation = conversations.find((room) => room.id === message.conversationId);
  if (!isMember(conversation, res.locals.user.id)) {
    return res.status(403).json({ error: 'Bạn không phải thành viên của phòng chat' });
  }
  res.locals.message = message;
  next();
}

function commitMessages(nextMessages: Message[], res: Response) {
  try {
    saveState({ messages: nextMessages });
    messages = nextMessages;
    return true;
  } catch (error) {
    console.error('Không lưu được thay đổi tin nhắn', error);
    res.status(500).json({ error: 'Không lưu được thay đổi tin nhắn' });
    return false;
  }
}

app.post('/api/messages/:id/reaction', requireAuth, requireMessageMember, (req, res) => {
  const { emoji } = req.body ?? {};
  if (typeof emoji !== 'string' || !emoji.trim() || emoji.length > 32) {
    return res.status(400).json({ error: 'Cảm xúc không hợp lệ' });
  }

  const user: User = res.locals.user;
  const message: Message = res.locals.message;
  const current = message.reactions ?? [];
  const matches = (reaction: Reaction) => reaction.userId === user.id && reaction.emoji === emoji;
  const reactions = current.some(matches)
    ? current.filter((reaction) => !matches(reaction))
    : [...current, { emoji, userId: user.id, userName: user.name }];
  if (!commitMessages(messages.map((item) => item.id === message.id ? { ...item, reactions } : item), res)) return;

  io.to(message.conversationId).emit('message:reaction_updated', { messageId: message.id, reactions });
  return res.json({ success: true, reactions });
});

app.post('/api/messages/:id/pin', requireAuth, requireMessageMember, (_req, res) => {
  const message: Message = res.locals.message;
  const isPinned = !message.isPinned;
  if (!commitMessages(messages.map((item) => item.id === message.id ? { ...item, isPinned } : item), res)) return;

  io.to(message.conversationId).emit('message:pin_updated', { messageId: message.id, isPinned });
  return res.json({ success: true, isPinned });
});

app.delete('/api/messages/:id', requireAuth, requireMessageMember, (_req, res) => {
  const message: Message = res.locals.message;
  if (message.senderId !== res.locals.user.id) {
    return res.status(403).json({ error: 'Chỉ người gửi có quyền xóa tin nhắn' });
  }
  if (!commitMessages(messages.filter((item) => item.id !== message.id), res)) return;

  io.to(message.conversationId).emit('message:deleted', { messageId: message.id });
  const members = conversations.find((room) => room.id === message.conversationId)?.members ?? [];
  emitToUsers(members.map((member) => member.userId), 'conversation:changed', { conversationId: message.conversationId });
  return res.json({ success: true });
});

// Upload endpoint (images, audio notes, docs)
app.post('/api/upload', requireAuth, upload.single('file'), (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Thiếu tệp hoặc định dạng tệp chưa được hỗ trợ' });
  }

  const url = `/uploads/${req.file.filename}`;
  const mime = req.file.mimetype;
  let type: 'image' | 'video' | 'audio' | 'document' | 'file' = 'file';

  if (mime.startsWith('image/')) type = 'image';
  else if (mime.startsWith('video/')) type = 'video';
  else if (mime.startsWith('audio/')) type = 'audio';
  else if (mime.includes('pdf') || mime.includes('word') || mime.includes('text')) type = 'document';

  const attachment: Attachment = {
    id: randomUUID(),
    name: req.file.originalname,
    url,
    size: req.file.size,
    type,
    mimeType: mime,
  };

  attachmentsById.set(attachment.id, { ownerId: res.locals.user.id, attachment });
  res.json({ success: true, attachment });
});

// Call history
app.get('/api/calls/history', requireAuth, (_req: Request, res: Response) => {
  const userId: string = res.locals.user.id;
  const enriched = callRecords.filter((call) => call.callerId === userId || call.receiverId === userId).map((c) => {
    const caller = users.find((u) => u.id === c.callerId);
    const receiver = users.find((u) => u.id === c.receiverId);
    return { ...c, caller, receiver };
  });
  res.json({ success: true, calls: enriched });
});

// Add contact
app.post('/api/contacts/add', requireAuth, (req: Request, res: Response) => {
  const { userId } = req.body;
  const user = users.find((u) => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ success: true, contact: user });
});

// ==========================================
// Socket.IO Real-time & WebRTC Signaling
// ==========================================
type ActiveCall = Pick<CallRecord, 'id' | 'conversationId' | 'callerId' | 'type' | 'createdAt'> & {
  receiverId: string;
  callerSocketId: string;
  receiverSocketId?: string;
  acceptedAt?: number;
  ringTimer?: NodeJS.Timeout;
};

const activeCalls = new Map<string, ActiveCall>();

function finishCall(call: ActiveCall, status: CallRecord['status']) {
  activeCalls.delete(call.id);
  clearTimeout(call.ringTimer);
  const record: CallRecord = {
    id: call.id, conversationId: call.conversationId, callerId: call.callerId, receiverId: call.receiverId,
    type: call.type, status, createdAt: call.createdAt,
    duration: call.acceptedAt ? Math.floor((Date.now() - call.acceptedAt) / 1000) : 0,
  };
  const nextRecords = [record, ...callRecords];
  try {
    saveState({ callRecords: nextRecords });
    callRecords = nextRecords;
  } catch (error) {
    console.error('Không lưu được lịch sử cuộc gọi', error);
  }
  if (status === 'rejected') {
    io.to(call.callerSocketId).emit('call:rejected', { callId: call.id });
    emitToUsers([call.receiverId], 'call:ended', { callId: call.id });
  } else {
    emitToUsers([call.callerId, call.receiverId], 'call:ended', { callId: call.id });
  }
  emitToUsers([call.callerId, call.receiverId], 'call:history-changed', { callId: call.id });
}

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const secret = process.env.JWT_SECRET;
  if(typeof token !== 'string' || !token){
    return next(new Error('Cần đăng nhập'));
  }
  if(!secret){
    return next(new Error('Server chưa có JWT_SECRET'));
  }
  try{
    const payload = jwt.verify(token, secret, {algorithms: ['HS256']});
    if(typeof payload === 'string' || typeof payload.sub !== 'string'){
      return next(new Error('Token không hợp lệ'));
    }
    const user = users.find((u) => u.id === payload.sub);
    if(!user){
      return next(new Error('Tài khoản không tồn tại'));
    }
    socket.data.userId = user.id;
    return next();
  }catch{
    return next(new Error('Token không hợp lệ hoặc đã hết hạn'))
  }
})
io.on('connection', (socket) => {
  const userId: string = socket.data.userId;
  const sockets = userSockets.get(userId) ?? new Set<string>();
  sockets.add(socket.id);
  userSockets.set(userId, sockets);
  const user = users.find((u) => u.id === userId);
  if(user && user.status === 'offline'){
    user.status = 'online';
  }
  io.emit('presence:update', {userId, status: 'online'});
  // Join a conversation room for real-time messages & typing
  socket.on('conversation:join', (conversationId: unknown, ack?: Function) => {
    const room = conversations.find((c) => c.id === conversationId);
    const isMember = room?.members.some((m) => m.userId === userId);
    if(!room || !isMember){
      if(typeof ack === 'function'){
        ack({ success: false, error: 'Không có quyền vào phòng' });
      }
      return;
    }
    socket.join(room.id);
    if(typeof ack === 'function'){
      ack({ success: true });
    }
  });

  socket.on('conversation:leave', (conversationId) => {
    socket.leave(conversationId);
  });

  socket.on('message:receipt', (data, ack) => {
    const { conversationId, messageIds, kind } = data ?? {};
    const room = conversations.find((item) => item.id === conversationId);
    const respond = (success: boolean) => {
      if (typeof ack === 'function') ack({ success });
    };
    if (!room || !isMember(room, userId) || (kind !== 'delivered' && kind !== 'read') ||
        (kind === 'read' && !socket.rooms.has(room.id)) ||
        !Array.isArray(messageIds) || !messageIds.length || messageIds.length > 50 ||
        !messageIds.every((id) => typeof id === 'string' && id.length <= 128)) {
      return respond(false);
    }

    // Use the JWT identity only. Duplicate receipts from other tabs are harmless.
    const ids = new Set(messageIds);
    const changed: string[] = [];
    const next = messages.map((message) => {
      if (message.conversationId !== room.id || !ids.has(message.id)) return message;
      const updated = recordReceipt(message, userId, kind);
      if (updated !== message) changed.push(message.id);
      return updated;
    });
    if (!changed.length) return respond(true);
    try {
      saveState({ messages: next });
    } catch (error) {
      console.error('Không lưu được trạng thái tin nhắn', error);
      return respond(false);
    }
    messages = next;
    emitToUsers(room.members.map((member) => member.userId), 'message:receipts', {
      conversationId, messageIds: changed, userId, kind,
    });
    if (kind === 'read') {
      const unreadCount = messages.filter((m) =>
        m.conversationId === conversationId && needsReceipt(m, userId, 'read')
      ).length;
      emitToUsers([userId], 'conversation:unread', { conversationId, unreadCount });
    }
    respond(true);
  });

  socket.on('typing:start', (data) => {
    if (!data || !user || !socket.rooms.has(data.conversationId)) return;
    socket.to(data.conversationId).emit('typing:started', {
      conversationId: data.conversationId, userId, userName: user.name,
    });
  });

  socket.on('typing:stop', (data) => {
    if (!data || !socket.rooms.has(data.conversationId)) return;
    socket.to(data.conversationId).emit('typing:stopped', { conversationId: data.conversationId, userId });
  });

  socket.on('call:invite', (data) => {
    if (!data || !user) return;
    const { targetUserId, callType, conversationId, callId } = data;
    const room = conversations.find((item) => item.id === conversationId && item.type === 'direct');
    if (typeof callId !== 'string' || callId.length > 100 || activeCalls.has(callId) ||
      (callType !== 'audio' && callType !== 'video') || targetUserId === userId ||
      !isMember(room, userId) || !isMember(room, targetUserId)) {
      socket.emit('call:failed', { callId, reason: 'invalid' });
      return;
    }

    const busy = [...activeCalls.values()].some((call) =>
      [call.callerId, call.receiverId].some((id) => id === userId || id === targetUserId),
    );
    if (busy) {
      socket.emit('call:failed', { callId, reason: 'busy' });
      return;
    }

    const call: ActiveCall = {
      id: callId, conversationId, callerId: userId, receiverId: targetUserId,
      callerSocketId: socket.id, type: callType, createdAt: new Date().toISOString(),
    };
    activeCalls.set(call.id, call);
    if (!userSockets.get(targetUserId)?.size) {
      finishCall(call, 'missed');
      socket.emit('call:failed', { callId, reason: 'offline' });
      return;
    }

    call.ringTimer = setTimeout(() => finishCall(call, 'missed'), 45_000);
    call.ringTimer.unref();
    emitToUsers([targetUserId], 'call:incoming', { callId, caller: user, callType, conversationId });
  });

  socket.on('call:accept', (data) => {
    const call = activeCalls.get(data?.callId);
    if (!call || call.receiverId !== userId || call.receiverSocketId) return;
    clearTimeout(call.ringTimer);
    call.receiverSocketId = socket.id;
    call.acceptedAt = Date.now();
    io.to(call.callerSocketId).emit('call:accepted', { callId: call.id, callee: user });
    for (const id of userSockets.get(userId) ?? []) {
      if (id !== socket.id) io.to(id).emit('call:ended', { callId: call.id });
    }
  });

  socket.on('call:reject', (data) => {
    const call = activeCalls.get(data?.callId);
    if (call && call.receiverId === userId && !call.receiverSocketId) finishCall(call, 'rejected');
  });

  socket.on('call:end', (data) => {
    const call = activeCalls.get(data?.callId);
    if (call && [call.callerSocketId, call.receiverSocketId].includes(socket.id)) {
      finishCall(call, call.acceptedAt ? 'completed' : 'missed');
    }
  });

  for (const [event, field] of [
    ['webrtc:offer', 'sdp'],
    ['webrtc:answer', 'sdp'],
    ['webrtc:ice-candidate', 'candidate'],
  ] as const) {
    socket.on(event, (data) => {
      const call = activeCalls.get(data?.callId);
      const peerId = call?.receiverSocketId && (
        socket.id === call.callerSocketId ? call.receiverSocketId :
        socket.id === call.receiverSocketId ? call.callerSocketId : undefined
      );
      if (!call || !peerId || !data[field]) return;
      io.to(peerId).emit(event, { callId: call.id, fromUserId: userId, [field]: data[field] });
    });
  }

  // ------------------------------------------
  // Group Video Conference Room Signaling
  // ------------------------------------------

  socket.on('group-room:join', ({ roomId } = {}) => {
    const group = conversations.find((room) => room.id === roomId && room.type === 'group');
    if (!isMember(group, userId)) return;
    socket.join(`room:${roomId}`);
    socket.to(`room:${roomId}`).emit('group-room:user-joined', { socketId: socket.id, user });
  });

  socket.on('group-room:leave', ({ roomId } = {}) => {
    socket.leave(`room:${roomId}`);
    socket.to(`room:${roomId}`).emit('group-room:user-left', { socketId: socket.id });
  });

  socket.on('group-room:signal', ({ targetSocketId, signal } = {}) => {
    const target = io.sockets.sockets.get(targetSocketId);
    if (!target || ![...socket.rooms].some((room) => room.startsWith('room:') && target.rooms.has(room))) return;
    io.to(targetSocketId).emit('group-room:signal', {
      senderSocketId: socket.id,
      signal,
    });
  });

  socket.on('group-room:media-state', ({ roomId, audioEnabled, videoEnabled, screenSharing } = {}) => {
    if (!socket.rooms.has('room:' + roomId)) return;
    socket.to(`room:${roomId}`).emit('group-room:media-state-changed', {
      socketId: socket.id,
      audioEnabled,
      videoEnabled,
      screenSharing,
    });
  });

  // Disconnection handler
  socket.on('disconnect', () => {
    for (const call of activeCalls.values()) {
      if ([call.callerSocketId, call.receiverSocketId].includes(socket.id)) {
        finishCall(call, call.acceptedAt ? 'completed' : 'missed');
      }
    }

    const set = userSockets.get(userId);
    set?.delete(socket.id);
    if (set?.size === 0) {
      userSockets.delete(userId);
      const disconnected = users.find((candidate) => candidate.id === userId);
      if (disconnected) {
        disconnected.status = 'offline';
        disconnected.lastSeen = new Date().toISOString();
      }
      io.emit('presence:update', { userId, status: 'offline' });
    }
  });
});

// ==========================================
// Vite Middleware / Production Server
// ==========================================

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function startServer() {
  if (!process.env.JWT_SECRET) throw new Error('Cần JWT_SECRET trước khi khởi động HustMess');
  const data = await loadSnapshot();
  if(data !== undefined){
    if(typeof data !== 'object' || data === null){
      throw new Error('Snapshot phải là JSON');
    }
    const snapshot = data as {
      users?: User[];
      conversations?: Conversation[];
      messages?: Message[];
      passwordHashes?: Record<string, string>;
      callRecords?: CallRecord[];
    };
    if(!Array.isArray(snapshot.users) || !Array.isArray(snapshot.conversations) || !Array.isArray(snapshot.messages)){
      throw new Error('Snapshot phải có đủ 3 trường users, conversations, messages');
    }
    users = snapshot.users;
    conversations = snapshot.conversations;
    messages = snapshot.messages;
    passwordHashes = snapshot.passwordHashes ?? {};
    if (Array.isArray(snapshot.callRecords)) callRecords = snapshot.callRecords;
  }
  users = users.map((user) => ({ ...user, status: 'offline' }));
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (process.env.BACKEND_ONLY !== 'true') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`[HustMess] Server running at http://localhost:${PORT}`);
    console.log(`[HustMess] WebRTC & Socket.IO signaling ready.`);
  });
}

startServer().catch((err) => {
  console.error('[HustMess] Error starting server:', err);
});
