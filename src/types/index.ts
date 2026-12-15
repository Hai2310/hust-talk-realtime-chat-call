// Types shared by the server and the client.

export type UserStatus = 'online' | 'away' | 'busy' | 'offline';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  mssv?: string;
  faculty?: string;
  bio?: string;
  /** Effective presence as seen by others. */
  status: UserStatus;
  statusMessage?: string;
  lastSeen?: string;
  role: 'student' | 'lecturer';
}

/** The signed-in user, with private preferences. */
export interface Me extends User {
  preferredStatus: Exclude<UserStatus, 'offline'>;
  showOnline: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  url: string;
  size: number;
  type: 'image' | 'video' | 'audio' | 'file';
  mimeType: string;
  /** Seconds, for voice messages. */
  duration?: number;
}

export interface Reaction {
  emoji: string;
  userId: string;
}

export type CallKind = 'audio' | 'video';
export type CallStatus = 'completed' | 'missed' | 'rejected' | 'cancelled';

export interface ReplyRef {
  id: string;
  senderId: string;
  content: string;
}

export type SystemEvent =
  | 'group_created'
  | 'members_added'
  | 'member_removed'
  | 'member_left'
  | 'group_renamed';

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  type: 'text' | 'image' | 'file' | 'audio' | 'call' | 'system';
  /** Ids of recipients whose device has received this message. */
  deliveredTo?: string[];
  content: string;
  attachments?: Attachment[];
  replyTo?: ReplyRef;
  reactions?: Reaction[];
  isPinned?: boolean;
  forwarded?: boolean;
  editedAt?: string;
  deletedAt?: string;
  createdAt: string;
  call?: { kind: CallKind; status: CallStatus; duration: number; group?: boolean };
  system?: { event: SystemEvent; targetIds?: string[]; value?: string };
  /** Set by the sending client to match its optimistic copy. */
  clientId?: string;
  /** Client only. */
  pending?: 'sending' | 'failed';
}

export type MemberRole = 'owner' | 'admin' | 'member';

export interface ConversationMember {
  userId: string;
  role: MemberRole;
  joinedAt: string;
  lastReadAt?: string;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  /** Groups only; direct chats take the partner's name. */
  name: string;
  avatar?: string;
  description?: string;
  members: ConversationMember[];
  createdAt: string;
  updatedAt: string;
  // Per viewer
  pinned: boolean;
  muted: boolean;
  unreadCount: number;
  lastMessage?: Message;
  meeting?: { participantIds: string[]; startedAt: string };
}

export interface CallRecord {
  id: string;
  conversationId: string;
  callerId: string;
  participantIds: string[];
  kind: CallKind;
  status: CallStatus;
  duration: number;
  group: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: 'missed_call' | 'added_to_group' | 'reaction' | 'mention' | 'meeting';
  actorId: string;
  conversationId: string;
  text?: string;
  createdAt: string;
  read: boolean;
}

export interface AppConfig {
  iceServers: RTCIceServer[];
  /** Set when Google sign-in is available (public Firebase web config). */
  firebase?: { apiKey: string; authDomain: string; projectId: string; appId?: string };
  /** Show the sample accounts on the sign-in page. */
  demo: boolean;
}

export interface Bootstrap {
  me: Me;
  users: User[];
  conversations: Conversation[];
  notifications: AppNotification[];
  calls: CallRecord[];
}

export interface MediaState {
  mic: boolean;
  cam: boolean;
  screen: boolean;
}

export interface SignalData {
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
