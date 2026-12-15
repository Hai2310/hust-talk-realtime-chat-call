import type { AppConfig, Attachment, Bootstrap, Conversation, Me, Message } from '../types';

// The token lives in sessionStorage so two tabs can be two different people;
// "remember me" also keeps a copy in localStorage for the next visit.
const KEY = 'hustmess_token';

const read = (storage: () => Storage) => {
  try {
    return storage().getItem(KEY);
  } catch {
    return null;
  }
};

let token = read(() => sessionStorage) || read(() => localStorage);

export const session = {
  get token() {
    return token;
  },
  set(value: string, remember: boolean) {
    token = value;
    try {
      sessionStorage.setItem(KEY, value);
      if (remember) localStorage.setItem(KEY, value);
    } catch {
      // private mode: keep it in memory
    }
  },
  clear() {
    try {
      if (localStorage.getItem(KEY) === token) localStorage.removeItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {
      // ignore
    }
    token = null;
  },
};

export class ApiError extends Error {
  constructor(public code: string, public status: number, public fields: Record<string, unknown> = {}) {
    super(code);
  }
}

async function request<T = { ok: true }>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${url}`, {
    method,
    headers,
    body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError('network', 0);
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'unknown', res.status, data.fields);
  return data as T;
}

type Auth = { token: string; user: Me };
const conv = (id: string) => `/conversations/${encodeURIComponent(id)}`;
const msg = (id: string) => `/messages/${encodeURIComponent(id)}`;

export const api = {
  config: () => request<AppConfig>('GET', '/config'),
  login: (identifier: string, password: string) => request<Auth>('POST', '/auth/login', { identifier, password }),
  register: (data: { name: string; email: string; mssv: string; faculty: string; password: string }) =>
    request<Auth>('POST', '/auth/register', data),
  google: (credential: string) => request<Auth>('POST', '/auth/google', { credential }),
  logout: () => request('POST', '/auth/logout'),
  bootstrap: () => request<Bootstrap>('GET', '/bootstrap'),

  updateMe: (data: Partial<Me>) => request<{ me: Me }>('PATCH', '/me', data),
  changePassword: (current: string, next: string) => request('POST', '/me/password', { current, next }),
  readNotifications: () => request('POST', '/notifications/read'),

  openDirect: (userId: string) => request<{ conversation: Conversation }>('POST', '/conversations/direct', { userId }),
  createGroup: (name: string, description: string, memberIds: string[]) =>
    request<{ conversation: Conversation }>('POST', '/conversations/group', { name, description, memberIds }),
  updateGroup: (id: string, data: { name?: string; description?: string; avatar?: string }) => request('PATCH', conv(id), data),
  setPrefs: (id: string, data: { pinned?: boolean; muted?: boolean }) => request('PATCH', `${conv(id)}/prefs`, data),
  addMembers: (id: string, userIds: string[]) => request('POST', `${conv(id)}/members`, { userIds }),
  setRole: (id: string, userId: string, role: 'admin' | 'member') => request('PATCH', `${conv(id)}/members/${userId}`, { role }),
  removeMember: (id: string, userId: string) => request('DELETE', `${conv(id)}/members/${userId}`),

  messages: (id: string, before?: string) =>
    request<{ messages: Message[]; hasMore: boolean }>('GET', `${conv(id)}/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  markRead: (id: string) => request('POST', `${conv(id)}/read`),
  send: (
    id: string,
    data: { content?: string; attachments?: Attachment[]; replyToId?: string; forwardOfId?: string; type?: 'audio'; clientId?: string }
  ) => request<{ message: Message }>('POST', `${conv(id)}/messages`, data),
  editMessage: (id: string, content: string) => request('PATCH', msg(id), { content }),
  recall: (id: string) => request('DELETE', msg(id)),
  react: (id: string, emoji: string) => request('POST', `${msg(id)}/reaction`, { emoji }),
  pinMessage: (id: string) => request('POST', `${msg(id)}/pin`),
  search: (q: string) => request<{ messages: Message[] }>('GET', `/search?q=${encodeURIComponent(q)}`),

  async upload(file: Blob, filename: string): Promise<Attachment> {
    const form = new FormData();
    form.append('file', file, filename);
    return (await request<{ attachment: Attachment }>('POST', '/upload', form)).attachment;
  },
};
