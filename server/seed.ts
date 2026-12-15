// Demo data created on first start. Every demo account uses the password below.
import { hashPassword, type Database, type StoredMember, type StoredUser } from './store';
import type { Message } from '../src/types';

export const DEMO_PASSWORD = '123456';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export function buildSeed(): Database {
  const user = (
    id: string,
    name: string,
    email: string,
    mssv: string,
    faculty: string,
    statusMessage: string,
    extra: Partial<StoredUser> = {}
  ): StoredUser => ({
    id,
    name,
    email,
    mssv,
    faculty,
    statusMessage,
    passwordHash: hashPassword(DEMO_PASSWORD),
    preferredStatus: 'online',
    showOnline: true,
    role: 'student',
    ...extra,
  });

  const users: StoredUser[] = [
    user('user-1', 'Minh Hải', 'hai.demo@sis.hust.edu.vn', '20235678', 'Trường CNTT & TT', 'Đang làm bài tập lớn Mạng máy tính'),
    user('user-2', 'Thu Trang', 'trang.nt221456@sis.hust.edu.vn', '20221456', 'Khoa Kỹ thuật Y sinh', 'Thực hành tại Lab C9'),
    user('user-3', 'Đức Anh', 'anh.nd233112@sis.hust.edu.vn', '20233112', 'Trường Điện - Điện tử', 'Trên thư viện Tạ Quang Bửu'),
    user('user-4', 'Lê Hoàng', 'hoang.lv214980@sis.hust.edu.vn', '20214980', 'Trường Cơ khí', 'Đang ở xưởng C1', { preferredStatus: 'busy' }),
    user('user-5', 'Nguyễn Văn Dũng', 'dung.nv@hust.edu.vn', 'GV201088', 'Trường CNTT & TT', 'Tiếp sinh viên tại B1-402', { role: 'lecturer' }),
  ];

  const members = (ids: string[], owner?: string): StoredMember[] =>
    ids.map((userId) => ({
      userId,
      role: userId === owner ? 'owner' : 'member',
      joinedAt: ago(60 * 24 * 5),
      lastReadAt: ago(0),
    }));

  const msg = (id: string, conversationId: string, senderId: string, minutes: number, content: string, extra: Partial<Message> = {}): Message => ({
    id,
    conversationId,
    senderId,
    type: 'text',
    content,
    createdAt: ago(minutes),
    ...extra,
  });

  return {
    users,
    sessions: {},
    conversations: [
      {
        id: 'conv-k68',
        type: 'group',
        name: 'K68 · Lập trình mạng',
        description: 'Trao đổi học phần IT4060',
        members: members(['user-1', 'user-2', 'user-3', 'user-4', 'user-5'], 'user-1'),
        createdAt: ago(60 * 24 * 5),
        updatedAt: ago(5),
      },
      {
        id: 'conv-trang',
        type: 'direct',
        name: '',
        members: members(['user-1', 'user-2']),
        createdAt: ago(60 * 24 * 3),
        updatedAt: ago(15),
      },
      {
        id: 'conv-dung',
        type: 'direct',
        name: '',
        members: members(['user-1', 'user-5']),
        createdAt: ago(60 * 24 * 2),
        updatedAt: ago(60),
      },
      {
        id: 'conv-robocon',
        type: 'group',
        name: 'Robocon Bách khoa',
        description: 'Đội tuyển công nghệ sáng tạo',
        members: members(['user-1', 'user-3', 'user-4'], 'user-4'),
        createdAt: ago(60 * 24 * 10),
        updatedAt: ago(120),
      },
    ],
    messages: [
      msg('m1', 'conv-robocon', 'user-4', 120, 'Chiều thứ Bảy họp đội ở xưởng C1 nhé, mang theo mạch điều khiển.'),
      msg('m2', 'conv-dung', 'user-5', 60, 'Thầy đã xem bản thiết kế kiến trúc của em. Dùng Socket.IO làm signaling cho WebRTC là hợp lý, em bổ sung thêm phần TURN.'),
      msg('m3', 'conv-k68', 'user-5', 55, 'Chào các em. Đề cương bài tập lớn đã cập nhật, hạn nộp báo cáo tiến độ là tuần 10.', {
        isPinned: true,
        reactions: [
          { emoji: '👍', userId: 'user-2' },
          { emoji: '👍', userId: 'user-1' },
        ],
      }),
      msg('m4', 'conv-k68', 'user-1', 40, 'Thầy cho em hỏi cấu hình TURN khi triển khai bằng Docker trên VPS được không ạ?'),
      msg('m5', 'conv-trang', 'user-2', 30, 'Hải ơi, xem giúp tớ phần lọc tín hiệu ECG với nhé.'),
      msg('m6', 'conv-trang', 'user-1', 22, 'Ok, gửi file qua đây, hoặc gọi video rồi chia sẻ màn hình cho nhanh.'),
      msg('m7', 'conv-trang', 'user-2', 15, 'Được, lát tớ gọi.'),
      msg('m8', 'conv-k68', 'user-3', 5, 'Tối nay 20h cả nhóm họp để chốt slide nhé mọi người.'),
    ],
    calls: [
      {
        id: 'call-seed-1',
        conversationId: 'conv-trang',
        callerId: 'user-2',
        participantIds: ['user-1', 'user-2'],
        kind: 'video',
        status: 'completed',
        duration: 345,
        group: false,
        createdAt: ago(60 * 24),
      },
    ],
    notifications: [],
  };
}
