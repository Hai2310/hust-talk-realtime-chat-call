// Authenticated REST API.
import crypto from 'crypto';
import path from 'path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { Attachment, Message, SystemEvent } from '../src/types';
import { MIN_REGISTER_PASSWORD_LENGTH } from '../shared/registration';
import { requireAuth, revokeSession, text, tokenKey, type AuthedRequest } from './auth';
import type { Context } from './context';
import { hashPassword, newId, now, verifyPassword, type StoredConversation } from './store';
import { removeFromMeeting } from './realtime';

const MAX_UPLOAD = 25 * 1024 * 1024;
const UPLOAD_URL = /^\/uploads\/[\w-]+(\.[a-z0-9]{1,8})?$/;

type ConvRequest = AuthedRequest & { conv: StoredConversation };

export function apiRouter(ctx: Context, uploadsDir: string) {
  const { db, save } = ctx;
  const router = Router();
  router.use(requireAuth(ctx));

  const me = (req: Request) => (req as AuthedRequest).user;

  /** Loads :id and rejects non-members. */
  const withConv = (req: Request, res: Response, next: NextFunction) => {
    const conv = ctx.findConversation(String(req.params.id));
    if (!conv || !ctx.memberOf(conv, me(req).id)) return res.status(404).json({ error: 'not_found' });
    (req as ConvRequest).conv = conv;
    next();
  };
  const convOf = (req: Request) => (req as ConvRequest).conv;

  const findOwnMessage = (req: Request) => {
    const message = db.messages.find((m) => m.id === String(req.params.id));
    const conv = message && ctx.findConversation(message.conversationId);
    if (!message || !conv || !ctx.memberOf(conv, me(req).id)) return null;
    return { message, conv };
  };

  const canManage = (conv: StoredConversation, userId: string) =>
    conv.type === 'group' && ['owner', 'admin'].includes(ctx.memberOf(conv, userId)?.role ?? '');

  const system = (conv: StoredConversation, senderId: string, event: SystemEvent, extra: { targetIds?: string[]; value?: string } = {}) =>
    ctx.addMessage(conv, { senderId, type: 'system', content: '', system: { event, ...extra } });

  const knownIds = (value: unknown): string[] =>
    Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && !!ctx.findUser(id)))] : [];

  // ---------- session data ----------
  router.get('/bootstrap', (req, res) => {
    const user = me(req);
    res.json({
      me: ctx.meUser(user),
      users: db.users.map(ctx.publicUser),
      conversations: db.conversations.filter((c) => ctx.memberOf(c, user.id)).map((c) => ctx.viewConversation(c, user.id)),
      notifications: db.notifications.filter((n) => n.userId === user.id),
      calls: db.calls.filter((c) => c.participantIds.includes(user.id)),
    });
  });

  router.patch('/me', (req, res) => {
    const user = me(req);
    const body = req.body;
    if (body.name !== undefined) user.name = text(body.name, 80) || user.name;
    if (body.bio !== undefined) user.bio = text(body.bio, 300);
    if (body.faculty !== undefined) user.faculty = text(body.faculty, 120);
    if (body.statusMessage !== undefined) user.statusMessage = text(body.statusMessage, 120);
    if (['online', 'away', 'busy'].includes(body.preferredStatus)) user.preferredStatus = body.preferredStatus;
    if (typeof body.showOnline === 'boolean') user.showOnline = body.showOnline;
    if (typeof body.avatar === 'string' && UPLOAD_URL.test(body.avatar)) user.avatar = body.avatar;
    save();
    ctx.pushUser(user);
    res.json({ me: ctx.meUser(user) });
  });

  router.post('/me/password', (req, res) => {
    const user = me(req);
    const next = typeof req.body?.next === 'string' ? req.body.next : '';
    if (!verifyPassword(String(req.body?.current || ''), user.passwordHash)) {
      return res.status(400).json({ error: 'bad_credentials' });
    }
    if (next.length < MIN_REGISTER_PASSWORD_LENGTH || new TextEncoder().encode(next).length > 72) return res.status(400).json({ error: 'weak_password' });
    user.passwordHash = hashPassword(next);
    // Sign out every other device
    const current = tokenKey((req as AuthedRequest).token);
    for (const [key, id] of Object.entries(db.sessions)) {
      if (id === user.id && key !== current) revokeSession(ctx, key);
    }
    save();
    res.json({ ok: true });
  });

  router.post('/notifications/read', (req, res) => {
    db.notifications.forEach((n) => {
      if (n.userId === me(req).id) n.read = true;
    });
    save();
    res.json({ ok: true });
  });

  // ---------- conversations ----------
  router.post('/conversations/direct', (req, res) => {
    const user = me(req);
    const targetId = String(req.body.userId || '');
    if (targetId === user.id || !ctx.findUser(targetId)) return res.status(400).json({ error: 'invalid_user' });
    let conv = db.conversations.find(
      (c) => c.type === 'direct' && ctx.memberOf(c, user.id) && ctx.memberOf(c, targetId)
    );
    if (!conv) {
      conv = {
        id: newId('conv'),
        type: 'direct',
        name: '',
        members: [user.id, targetId].map((userId) => ({ userId, role: 'member', joinedAt: now() })),
        createdAt: now(),
        updatedAt: now(),
      };
      db.conversations.push(conv);
      save();
      ctx.pushConversation(conv);
    }
    res.json({ conversation: ctx.viewConversation(conv, user.id) });
  });

  router.post('/conversations/group', (req, res) => {
    const user = me(req);
    const name = text(req.body.name, 80);
    const others = knownIds(req.body.memberIds).filter((id) => id !== user.id);
    if (!name || others.length === 0) return res.status(400).json({ error: 'missing_fields' });
    const conv: StoredConversation = {
      id: newId('conv'),
      type: 'group',
      name,
      description: text(req.body.description, 200),
      members: [user.id, ...others].map((userId) => ({
        userId,
        role: userId === user.id ? 'owner' : 'member',
        joinedAt: now(),
      })),
      createdAt: now(),
      updatedAt: now(),
    };
    db.conversations.push(conv);
    system(conv, user.id, 'group_created', { value: name });
    others.forEach((id) => ctx.notify(id, { type: 'added_to_group', actorId: user.id, conversationId: conv.id }));
    res.json({ conversation: ctx.viewConversation(conv, user.id) });
  });

  router.patch('/conversations/:id', withConv, (req, res) => {
    const conv = convOf(req);
    const user = me(req);
    if (!canManage(conv, user.id)) return res.status(403).json({ error: 'forbidden' });
    const name = text(req.body.name, 80);
    if (req.body.description !== undefined) conv.description = text(req.body.description, 200);
    if (typeof req.body.avatar === 'string' && UPLOAD_URL.test(req.body.avatar)) conv.avatar = req.body.avatar;
    if (name && name !== conv.name) {
      conv.name = name;
      system(conv, user.id, 'group_renamed', { value: name });
    } else {
      ctx.pushConversation(conv);
    }
    save();
    res.json({ ok: true });
  });

  router.patch('/conversations/:id/prefs', withConv, (req, res) => {
    const member = ctx.memberOf(convOf(req), me(req).id)!;
    if (typeof req.body.pinned === 'boolean') member.pinned = req.body.pinned;
    if (typeof req.body.muted === 'boolean') member.muted = req.body.muted;
    save();
    ctx.toUser(member.userId, 'conversation:upsert', ctx.viewConversation(convOf(req), member.userId));
    res.json({ ok: true });
  });

  router.post('/conversations/:id/members', withConv, (req, res) => {
    const conv = convOf(req);
    const user = me(req);
    if (!canManage(conv, user.id)) return res.status(403).json({ error: 'forbidden' });
    const added = knownIds(req.body.userIds).filter((id) => !ctx.memberOf(conv, id));
    if (added.length) {
      added.forEach((userId) => conv.members.push({ userId, role: 'member', joinedAt: now() }));
      system(conv, user.id, 'members_added', { targetIds: added });
      added.forEach((id) => ctx.notify(id, { type: 'added_to_group', actorId: user.id, conversationId: conv.id }));
    }
    res.json({ ok: true });
  });

  router.patch('/conversations/:id/members/:userId', withConv, (req, res) => {
    const conv = convOf(req);
    const target = ctx.memberOf(conv, String(req.params.userId));
    const role = req.body.role;
    if (ctx.memberOf(conv, me(req).id)!.role !== 'owner' || !target || target.role === 'owner') {
      return res.status(403).json({ error: 'forbidden' });
    }
    if (role !== 'admin' && role !== 'member') return res.status(400).json({ error: 'invalid_role' });
    target.role = role;
    save();
    ctx.pushConversation(conv);
    res.json({ ok: true });
  });

  router.delete('/conversations/:id/members/:userId', withConv, (req, res) => {
    const conv = convOf(req);
    const user = me(req);
    const targetId = String(req.params.userId);
    const target = ctx.memberOf(conv, targetId);
    const leaving = targetId === user.id;
    if (conv.type !== 'group' || !target) return res.status(400).json({ error: 'invalid_user' });
    if (!leaving && (!canManage(conv, user.id) || target.role === 'owner')) {
      return res.status(403).json({ error: 'forbidden' });
    }
    removeFromMeeting(ctx, conv.id, targetId);
    conv.members = conv.members.filter((m) => m.userId !== targetId);
    ctx.toUser(targetId, 'conversation:removed', { id: conv.id });
    if (conv.members.length === 0) {
      db.conversations = db.conversations.filter((c) => c.id !== conv.id);
      db.messages = db.messages.filter((m) => m.conversationId !== conv.id);
    } else {
      if (!conv.members.some((m) => m.role === 'owner')) {
        (conv.members.find((m) => m.role === 'admin') || conv.members[0]).role = 'owner';
      }
      system(conv, user.id, leaving ? 'member_left' : 'member_removed', { targetIds: [targetId] });
    }
    save();
    res.json({ ok: true });
  });

  // ---------- messages ----------
  router.get('/conversations/:id/messages', withConv, (req, res) => {
    const all = db.messages.filter((m) => m.conversationId === convOf(req).id);
    const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit), 10) || 40, 1), 100);
    const before = typeof req.query.before === 'string' ? all.findIndex((m) => m.id === req.query.before) : -1;
    const end = before === -1 ? all.length : before;
    const start = Math.max(0, end - limit);
    res.json({ messages: all.slice(start, end), hasMore: start > 0 });
  });

  router.post('/conversations/:id/read', withConv, (req, res) => {
    const conv = convOf(req);
    const member = ctx.memberOf(conv, me(req).id)!;
    member.lastReadAt = now();
    save();
    ctx.toMembers(conv, 'conversation:read', { conversationId: conv.id, userId: member.userId, at: member.lastReadAt });
    res.json({ ok: true });
  });

  const cleanAttachments = (value: unknown): Attachment[] =>
    (Array.isArray(value) ? value.slice(0, 10) : [])
      .filter((a) => a && typeof a.url === 'string' && UPLOAD_URL.test(a.url))
      .map((a) => ({
        id: String(a.id),
        name: String(a.name).slice(0, 200),
        url: a.url,
        size: Number(a.size) || 0,
        type: ['image', 'video', 'audio'].includes(a.type) ? a.type : 'file',
        mimeType: String(a.mimeType).slice(0, 120),
        duration: Number(a.duration) || undefined,
      }));

  router.post('/conversations/:id/messages', withConv, (req, res) => {
    const conv = convOf(req);
    const user = me(req);
    let content = text(req.body.content, 5000);
    let attachments = cleanAttachments(req.body.attachments);
    let forwarded = false;

    if (req.body.forwardOfId) {
      const source = db.messages.find((m) => m.id === req.body.forwardOfId && !m.deletedAt);
      const from = source && ctx.findConversation(source.conversationId);
      if (!source || !from || !ctx.memberOf(from, user.id)) return res.status(404).json({ error: 'not_found' });
      content = source.content;
      attachments = source.attachments || [];
      forwarded = true;
    }
    if (!content && attachments.length === 0) return res.status(400).json({ error: 'empty_message' });

    const replied = db.messages.find((m) => m.id === req.body.replyToId && m.conversationId === conv.id);
    const type: Message['type'] = !attachments.length
      ? 'text'
      : attachments.every((a) => a.type === 'image')
        ? 'image'
        : req.body.type === 'audio' && attachments[0].type === 'audio'
          ? 'audio'
          : 'file';

    ctx.memberOf(conv, user.id)!.lastReadAt = now();
    const message = ctx.addMessage(conv, {
      senderId: user.id,
      type,
      content,
      attachments: attachments.length ? attachments : undefined,
      replyTo: replied && {
        id: replied.id,
        senderId: replied.senderId,
        content: (replied.content || replied.attachments?.[0]?.name || '').slice(0, 140),
      },
      forwarded: forwarded || undefined,
      clientId: text(req.body.clientId, 60) || undefined,
    });

    // @Name mentions in groups
    if (conv.type === 'group') {
      const lower = content.toLowerCase();
      conv.members.forEach((m) => {
        const target = ctx.findUser(m.userId);
        if (target && lower.includes(`@${target.name.toLowerCase()}`)) {
          ctx.notify(m.userId, { type: 'mention', actorId: user.id, conversationId: conv.id, text: content.slice(0, 140) });
        }
      });
    }
    res.json({ message });
  });

  router.patch('/messages/:id', (req, res) => {
    const found = findOwnMessage(req);
    const content = text(req.body.content, 5000);
    if (!found) return res.status(404).json({ error: 'not_found' });
    const { message, conv } = found;
    if (message.senderId !== me(req).id || message.deletedAt || message.type !== 'text') {
      return res.status(403).json({ error: 'forbidden' });
    }
    if (!content) return res.status(400).json({ error: 'empty_message' });
    message.content = content;
    message.editedAt = now();
    save();
    ctx.toMembers(conv, 'message:updated', message);
    ctx.pushConversation(conv);
    res.json({ message });
  });

  // Recall: the message stays as a placeholder for everyone.
  router.delete('/messages/:id', (req, res) => {
    const found = findOwnMessage(req);
    if (!found) return res.status(404).json({ error: 'not_found' });
    const { message, conv } = found;
    if (message.senderId !== me(req).id || message.type === 'system' || message.type === 'call') {
      return res.status(403).json({ error: 'forbidden' });
    }
    Object.assign(message, {
      deletedAt: now(),
      content: '',
      type: 'text',
      attachments: undefined,
      reactions: undefined,
      isPinned: false,
    });
    save();
    ctx.toMembers(conv, 'message:updated', message);
    ctx.pushConversation(conv);
    res.json({ ok: true });
  });

  router.post('/messages/:id/reaction', (req, res) => {
    const found = findOwnMessage(req);
    const emoji = text(req.body.emoji, 8);
    if (!found || found.message.deletedAt || !emoji) return res.status(404).json({ error: 'not_found' });
    const { message, conv } = found;
    const userId = me(req).id;
    // One reaction per person: same emoji removes it, another replaces it.
    const previous = message.reactions?.find((r) => r.userId === userId);
    message.reactions = (message.reactions || []).filter((r) => r.userId !== userId);
    if (previous?.emoji !== emoji) {
      message.reactions.push({ emoji, userId });
      ctx.notify(message.senderId, { type: 'reaction', actorId: userId, conversationId: conv.id, text: emoji });
    }
    save();
    ctx.toMembers(conv, 'message:updated', message);
    res.json({ ok: true });
  });

  router.post('/messages/:id/pin', (req, res) => {
    const found = findOwnMessage(req);
    if (!found || found.message.deletedAt) return res.status(404).json({ error: 'not_found' });
    found.message.isPinned = !found.message.isPinned;
    save();
    ctx.toMembers(found.conv, 'message:updated', found.message);
    res.json({ ok: true });
  });

  router.get('/search', (req, res) => {
    const q = text(req.query.q, 100).toLowerCase();
    if (q.length < 2) return res.json({ messages: [] });
    const mine = new Set(db.conversations.filter((c) => ctx.memberOf(c, me(req).id)).map((c) => c.id));
    const hits = db.messages.filter(
      (m) =>
        mine.has(m.conversationId) &&
        (m.content.toLowerCase().includes(q) || m.attachments?.some((a) => a.name.toLowerCase().includes(q)))
    );
    res.json({ messages: hits.slice(-30).reverse() });
  });

  // ---------- uploads ----------
  const upload = multer({
    storage: multer.diskStorage({
      destination: uploadsDir,
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${crypto.randomUUID()}${/^\.[a-z0-9]{1,8}$/.test(ext) ? ext : ''}`);
      },
    }),
    limits: { fileSize: MAX_UPLOAD, files: 1 },
  });

  router.post('/upload', (req, res) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) return res.status(413).json({ error: 'file_too_large' });
      const file = req.file;
      if (!file) return res.status(400).json({ error: 'missing_fields' });
      const mime = file.mimetype;
      const kind = /^image\/(png|jpe?g|gif|webp|avif)$/.test(mime)
        ? 'image'
        : mime.startsWith('video/')
          ? 'video'
          : mime.startsWith('audio/')
            ? 'audio'
            : 'file';
      const attachment: Attachment = {
        id: newId('att'),
        // multer reads the multipart filename as latin1; browsers send UTF-8
        name: Buffer.from(file.originalname, 'latin1').toString('utf8'),
        url: `/uploads/${file.filename}`,
        size: file.size,
        type: kind,
        mimeType: mime,
      };
      res.json({ attachment });
    });
  });

  return router;
}
