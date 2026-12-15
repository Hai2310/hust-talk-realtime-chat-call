import type { User, Conversation, Message, Attachment } from '../types';
import { backendUrl } from './backend';
import { readRegistrationErrors, type RegistrationErrors } from '../../shared/registration';

export type RegisterInput = {
  name: string;
  email: string;
  mssv: string;
  password: string;
  faculty?: string;
};

export class RegistrationError extends Error {
  constructor(
    message: string,
    public readonly fields: RegistrationErrors,
    public readonly isConflict: boolean,
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'hustmess_token';

function getToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  return fetch(backendUrl(input), { ...init, headers });
}

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    throw new Error(data?.error ?? 'Yêu cầu thất bại (HTTP ' + res.status + ')');
  }
  return data;
}

export const api = {
  getToken,

  logout() {
    sessionStorage.removeItem(TOKEN_KEY);
  },

  async getMe(): Promise<User> {
    const token = getToken();
    const res = await apiFetch('/api/auth/me');
    if (res.status === 401 && getToken() === token) {
      sessionStorage.removeItem(TOKEN_KEY);
    }
    const data = await readJson<{ user: User }>(res);
    return data.user;
  },

  async login(email: string, password: string): Promise<User> {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await readJson<{ user: User; token: string }>(res);
    if (!data.token || !data.user) {
      throw new Error('Server chưa trả về thông tin đăng nhập hợp lệ');
    }
    sessionStorage.setItem(TOKEN_KEY, data.token);
    return data.user;
  },

  async register({ name, email, mssv, password }: RegisterInput): Promise<void> {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, mssv, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new RegistrationError(
        typeof data?.error === 'string' ? data.error : 'Không thể đăng ký tài khoản',
        readRegistrationErrors(data?.fieldErrors),
        res.status === 409,
      );
    }
    await readJson<{ user: User }>(res);
  },

  async getUsers(): Promise<User[]> {
    const res = await apiFetch('/api/users');
    const data = await readJson<{ users: User[] }>(res);
    return data.users;
  },

  async updateProfile(profileData: Partial<User>): Promise<User> {
    const res = await apiFetch('/api/users/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profileData),
    });
    const data = await readJson<{ user: User }>(res);
    return data.user;
  },

  async getConversations(): Promise<Conversation[]> {
    const res = await apiFetch('/api/conversations');
    const data = await readJson<{ conversations: Conversation[] }>(res);
    return data.conversations;
  },

  async createDirectConversation(targetUserId: string): Promise<Conversation> {
    const res = await apiFetch('/api/conversations/direct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId }),
    });
    const data = await readJson<{ conversation: Conversation }>(res);
    return data.conversation;
  },

  async createGroupConversation(name: string, description: string, memberIds: string[]): Promise<Conversation> {
    const res = await apiFetch('/api/conversations/group', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, memberIds }),
    });
    const data = await readJson<{ conversation: Conversation }>(res);
    return data.conversation;
  },

  async getMessages(conversationId: string, before?: string) {
    const query = before ? '?' + new URLSearchParams({ before }) : '';
    const res = await apiFetch('/api/conversations/' + conversationId + '/messages' + query);
    return readJson<{ messages: Message[]; nextBefore: string | null }>(res);
  },

  async addGroupMember(conversationId: string, userId: string): Promise<Conversation> {
    const res = await apiFetch('/api/conversations/' + conversationId + '/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return (await readJson<{ conversation: Conversation }>(res)).conversation;
  },

  async removeGroupMember(conversationId: string, userId: string): Promise<Conversation> {
    const res = await apiFetch('/api/conversations/' + conversationId + '/members/' + encodeURIComponent(userId), {
      method: 'DELETE',
    });
    return (await readJson<{ conversation: Conversation }>(res)).conversation;
  },

  async getRtcConfig() {
    const res = await apiFetch('/api/rtc-config');
    return readJson<{ iceServers: RTCIceServer[] }>(res);
  },

  async sendMessage(
    conversationId: string,
    content: string,
    type: 'text' | 'image' | 'file' | 'audio' = 'text',
    attachments?: Attachment[],
    replyTo?: { id: string; senderName: string; content: string },
    clientId?: string,
  ): Promise<Message> {
    const res = await apiFetch(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, type, attachments, replyTo, clientId }),
    });
    const data = await readJson<{ message: Message }>(res);
    return data.message;
  },

  async toggleReaction(messageId: string, emoji: string) {
    const res = await apiFetch(`/api/messages/${messageId}/reaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji }),
    });
    return res.json();
  },

  async togglePin(messageId: string) {
    const res = await apiFetch(`/api/messages/${messageId}/pin`, {
      method: 'POST',
    });
    return res.json();
  },

  async deleteMessage(messageId: string) {
    const res = await apiFetch(`/api/messages/${messageId}`, {
      method: 'DELETE',
    });
    return res.json();
  },

  async uploadFile(file: File | Blob, filename?: string): Promise<Attachment> {
    const formData = new FormData();
    formData.append('file', file, filename || (file instanceof File ? file.name : 'audio-note.webm'));

    const res = await apiFetch('/api/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await readJson<{ attachment: Attachment }>(res);
    return data.attachment;
  },

  async getCallHistory() {
    const res = await apiFetch('/api/calls/history');
    return res.json();
  },
};
