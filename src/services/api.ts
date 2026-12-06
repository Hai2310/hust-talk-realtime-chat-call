import { User, Conversation, Message, Attachment } from '../types';

// Each browser tab keeps its own acting user so several tabs can chat as
// different users at the same time (sent to the server as `x-user-id`).
const USER_KEY = 'hustmess_user';
const LOGGED_OUT_KEY = 'hustmess_logged_out';

function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

let activeUserId: string | null = readSession(USER_KEY);

function setActiveUser(userId: string | null) {
  activeUserId = userId;
  try {
    if (userId) {
      sessionStorage.setItem(USER_KEY, userId);
      sessionStorage.removeItem(LOGGED_OUT_KEY);
    } else {
      sessionStorage.removeItem(USER_KEY);
      sessionStorage.setItem(LOGGED_OUT_KEY, '1');
    }
  } catch {
    // ignore storage errors (private mode)
  }
}

function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (activeUserId) headers.set('x-user-id', activeUserId);
  return fetch(input, { ...init, headers });
}

export const api = {
  /** True when this tab explicitly logged out (so we must not auto-login). */
  isLoggedOut(): boolean {
    return readSession(LOGGED_OUT_KEY) === '1';
  },

  logout() {
    setActiveUser(null);
  },

  async getMe(): Promise<User> {
    const res = await apiFetch('/api/auth/me');
    const data = await res.json();
    setActiveUser(data.user.id);
    return data.user;
  },

  async switchDemoUser(userId: string): Promise<User> {
    const res = await apiFetch('/api/auth/switch-demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    setActiveUser(data.user.id);
    return data.user;
  },

  async login(email: string): Promise<User> {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    setActiveUser(data.user.id);
    return data.user;
  },

  async loginWithGoogle(info: { email: string; name?: string; avatar?: string }): Promise<User> {
    const res = await apiFetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info),
    });
    const data = await res.json();
    setActiveUser(data.user.id);
    return data.user;
  },

  async register(info: { name: string; email: string; mssv: string; faculty?: string; id?: string }): Promise<User> {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Registration failed');
    }
    setActiveUser(data.user.id);
    return data.user;
  },

  async getUsers(): Promise<User[]> {
    const res = await apiFetch('/api/users');
    const data = await res.json();
    return data.users;
  },

  async updateProfile(profileData: Partial<User>): Promise<User> {
    const res = await apiFetch('/api/users/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profileData),
    });
    const data = await res.json();
    return data.user;
  },

  async getConversations(userId?: string): Promise<Conversation[]> {
    const url = userId ? `/api/conversations?userId=${userId}` : '/api/conversations';
    const res = await apiFetch(url);
    const data = await res.json();
    return data.conversations;
  },

  async createDirectConversation(targetUserId: string): Promise<Conversation> {
    const res = await apiFetch('/api/conversations/direct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId }),
    });
    const data = await res.json();
    return data.conversation;
  },

  async createGroupConversation(name: string, description: string, memberIds: string[]): Promise<Conversation> {
    const res = await apiFetch('/api/conversations/group', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, memberIds }),
    });
    const data = await res.json();
    return data.conversation;
  },

  async getMessages(conversationId: string): Promise<Message[]> {
    const res = await apiFetch(`/api/conversations/${conversationId}/messages`);
    const data = await res.json();
    return data.messages;
  },

  async sendMessage(
    conversationId: string,
    content: string,
    type: 'text' | 'image' | 'file' | 'audio' = 'text',
    attachments?: Attachment[],
    replyTo?: { id: string; senderName: string; content: string }
  ): Promise<Message> {
    const res = await apiFetch(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, type, attachments, replyTo }),
    });
    const data = await res.json();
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
    const data = await res.json();
    return data.attachment;
  },

  async getCallHistory() {
    const res = await apiFetch('/api/calls/history');
    return res.json();
  },
};
