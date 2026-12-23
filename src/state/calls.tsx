// One active call at a time: either a 1:1 call or a group meeting.
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLanguage, type TKey } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { ask, socket } from '../services/socket';
import { sounds } from '../services/soundEffects';
import { getLocalTracks, Peer, VIDEO, videoBudget, type LocalTracks } from '../services/webrtc';
import type { CallKind, CallStatus, MediaState, SignalData } from '../types';
import { useApp } from './store';

export interface RemotePeer {
  peerId: string;
  userId: string;
  stream: MediaStream;
  media: MediaState;
  state: RTCPeerConnectionState;
}

export interface ActiveCall {
  mode: 'direct' | 'meeting';
  conversationId: string;
  kind: CallKind;
  callId?: string;
  partnerId?: string;
  phase: 'starting' | 'ringing' | 'active';
  /** Set once media first flows; drives the timer. */
  connectedAt?: number;
}

export interface Incoming {
  callId: string;
  callerId: string;
  kind: CallKind;
  conversationId: string;
}

const NO_TRACKS: LocalTracks = { audio: null, video: null };

function useCallsState() {
  const language = useLanguage();
  const app = useApp();
  const { notice } = app;
  // Socket handlers are bound once, so read the current language and people here
  const latest = useRef({ t: language.t, usersById: app.usersById });
  latest.current = { t: language.t, usersById: app.usersById };
  const t: typeof language.t = (key, vars) => latest.current.t(key, vars);
  const [call, setCall] = useState<ActiveCall | null>(null);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [peers, setPeers] = useState<RemotePeer[]>([]);
  const [media, setMedia] = useState<MediaState>({ mic: false, cam: false, screen: false });
  const [preview, setPreview] = useState<MediaStream | null>(null);

  const callRef = useRef<ActiveCall | null>(null);
  const incomingRef = useRef<Incoming | null>(null);
  const tracks = useRef<LocalTracks>(NO_TRACKS);
  const screen = useRef<MediaStreamTrack | null>(null);
  const mediaRef = useRef(media);
  const connections = useRef(new Map<string, Peer>());
  /** Signals that arrived before the connection object existed. */
  const early = useRef(new Map<string, SignalData[]>());
  const ice = useRef<RTCIceServer[]>([]);
  const startToken = useRef(0);

  const updateCall = (next: ActiveCall | null) => {
    callRef.current = next;
    setCall(next);
  };
  const patchCall = (patch: Partial<ActiveCall>) => callRef.current && updateCall({ ...callRef.current, ...patch });
  const updateIncoming = (next: Incoming | null) => {
    incomingRef.current = next;
    setIncoming(next);
    if (next) sounds.ring();
    else sounds.stopRing();
  };

  const outgoingVideo = () => screen.current || tracks.current.video;
  const localTracks = (): LocalTracks => ({ audio: tracks.current.audio, video: outgoingVideo() });

  const publish = () => {
    const next = { mic: !!tracks.current.audio?.enabled, cam: !!tracks.current.video, screen: !!screen.current };
    mediaRef.current = next;
    setMedia(next);
    const video = outgoingVideo();
    setPreview(video ? new MediaStream([video]) : null);
    connections.current.forEach((p) => p.setTrack('video', video));
    const current = callRef.current;
    if (current?.mode === 'direct' && current.callId) socket.emit('call:media', { callId: current.callId, media: next });
    if (current?.mode === 'meeting') socket.emit('meet:media', { conversationId: current.conversationId, media: next });
  };

  const releaseMedia = () => {
    tracks.current.audio?.stop();
    tracks.current.video?.stop();
    screen.current?.stop();
    tracks.current = NO_TRACKS;
    screen.current = null;
    setPreview(null);
  };

  const reset = () => {
    startToken.current++;
    sounds.stopRing();
    connections.current.forEach((p) => p.close());
    connections.current.clear();
    early.current.clear();
    releaseMedia();
    setPeers([]);
    updateCall(null);
  };

  // Each meeting peer is a separate upload, so the video budget shrinks as the room grows
  const retune = () => {
    const budget = videoBudget(connections.current.size);
    connections.current.forEach((p) => p.setVideoBudget(budget));
  };

  const patchPeer = (peerId: string, patch: Partial<RemotePeer>) =>
    setPeers((list) => list.map((p) => (p.peerId === peerId ? { ...p, ...patch } : p)));

  const connect = (peerId: string, userId: string, remoteMedia: MediaState, send: (data: SignalData) => void) => {
    connections.current.get(peerId)?.close();
    const peer = new Peer(ice.current, localTracks, send, (state) => {
      patchPeer(peerId, { state });
      if (state === 'connected' && !callRef.current?.connectedAt) patchCall({ connectedAt: Date.now() });
      if (state === 'failed' && callRef.current?.mode === 'direct') {
        notice(t('call_failed'));
        hangUp();
      }
    });
    connections.current.set(peerId, peer);
    retune();
    setPeers((list) => [
      ...list.filter((p) => p.peerId !== peerId),
      { peerId, userId, stream: peer.stream, media: remoteMedia, state: 'new' },
    ]);
    early.current.get(peerId)?.forEach((data) => peer.receive(data));
    early.current.delete(peerId);
    return peer;
  };

  const route = (peerId: string, data: SignalData) => {
    const peer = connections.current.get(peerId);
    if (peer) peer.receive(data);
    else early.current.set(peerId, [...(early.current.get(peerId) || []), data]);
  };

  /** Ask for mic/camera. Returns false if the call was abandoned meanwhile. */
  const prepare = async (kind: CallKind, withCamera: boolean) => {
    const token = ++startToken.current;
    const config = await api.config().catch(() => ({ iceServers: [] as RTCIceServer[] }));
    const got = await getLocalTracks(withCamera);
    if (token !== startToken.current) {
      got.audio?.stop();
      got.video?.stop();
      return false;
    }
    ice.current = config.iceServers;
    tracks.current = got;
    if (!got.audio && !got.video) notice(t('noDevices'));
    else if (kind === 'video' && withCamera && !got.video) notice(t('noCamera'));
    publish();
    return true;
  };

  const startCall = async (conversationId: string, partnerId: string, kind: CallKind) => {
    if (callRef.current || incomingRef.current) return notice(t('call_already_in_call'));
    updateCall({ mode: 'direct', conversationId, partnerId, kind, phase: 'starting' });
    if (!(await prepare(kind, kind === 'video'))) return;
    const reply = await ask<{ callId: string }>('call:start', { conversationId, kind });
    if (reply.error) {
      notice(t(`call_${reply.error}` as TKey));
      return reset();
    }
    // The user may have hung up while the server was answering
    if (!callRef.current) return socket.emit('call:end', { callId: reply.callId });
    patchCall({ callId: reply.callId, phase: 'ringing' });
    sounds.ringback();
  };

  const accept = async () => {
    const offer = incomingRef.current;
    if (!offer) return;
    updateIncoming(null);
    updateCall({
      mode: 'direct',
      conversationId: offer.conversationId,
      partnerId: offer.callerId,
      kind: offer.kind,
      callId: offer.callId,
      phase: 'starting',
    });
    if (!(await prepare(offer.kind, offer.kind === 'video'))) return;
    // Be ready for the offer before telling the caller to send it
    connect(offer.callId, offer.callerId, { mic: true, cam: offer.kind === 'video', screen: false }, (data) =>
      socket.emit('call:signal', { callId: offer.callId, data })
    );
    const reply = await ask('call:accept', { callId: offer.callId });
    if (reply.error) {
      notice(t('call_gone'));
      return reset();
    }
    patchCall({ phase: 'active' });
    socket.emit('call:media', { callId: offer.callId, media: mediaRef.current });
  };

  const decline = () => {
    if (!incomingRef.current) return;
    socket.emit('call:reject', { callId: incomingRef.current.callId });
    updateIncoming(null);
  };

  const joinMeeting = async (conversationId: string) => {
    if (callRef.current?.conversationId === conversationId) return;
    if (callRef.current || incomingRef.current) return notice(t('call_already_in_call'));
    updateCall({ mode: 'meeting', conversationId, kind: 'video', phase: 'starting' });
    if (!(await prepare('video', true))) return;
    const reply = await ask<{ peers: { peerId: string; userId: string; media: MediaState }[] }>('meet:join', {
      conversationId,
      media: mediaRef.current,
    });
    if (reply.error) {
      notice(t(`call_${reply.error}` as TKey));
      return reset();
    }
    if (!callRef.current) return socket.emit('meet:leave', { conversationId });
    patchCall({ phase: 'active', connectedAt: Date.now() });
    // The newcomer offers to everyone already in the room
    reply.peers.forEach((p) =>
      connect(p.peerId, p.userId, p.media, (data) => socket.emit('meet:signal', { conversationId, to: p.peerId, data })).offer()
    );
  };

  const hangUp = () => {
    const current = callRef.current;
    if (!current) return;
    if (current.mode === 'meeting') socket.emit('meet:leave', { conversationId: current.conversationId });
    else if (current.callId) socket.emit('call:end', { callId: current.callId });
    sounds.callEnd();
    reset();
  };

  const toggleMic = () => {
    const audio = tracks.current.audio;
    if (!audio) return notice(t('micDenied'));
    audio.enabled = !audio.enabled;
    publish();
  };

  // Turning the camera off stops the track so the camera light goes out.
  const toggleCam = async () => {
    if (tracks.current.video) {
      tracks.current.video.stop();
      tracks.current = { ...tracks.current, video: null };
      return publish();
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO });
      const video = stream.getVideoTracks()[0];
      if (!callRef.current) return video.stop();
      tracks.current = { ...tracks.current, video };
      publish();
    } catch {
      notice(t('noCamera'));
    }
  };

  const stopShare = () => {
    screen.current?.stop();
    screen.current = null;
    publish();
  };

  const toggleScreen = async () => {
    if (screen.current) return stopShare();
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      if (!callRef.current) return track.stop();
      // Tells the encoder to keep text sharp rather than the frame rate high
      track.contentHint = 'detail';
      track.onended = stopShare;
      screen.current = track;
      publish();
    } catch {
      // user closed the picker
    }
  };

  const roundTrip = async () => (await connections.current.values().next().value?.roundTripMs()) ?? null;

  // The handlers below only touch refs and state setters, so binding once is safe.
  useEffect(() => {
    const handlers: Record<string, (payload: any) => void> = {
      'call:incoming': (data: Incoming) => {
        if (callRef.current || incomingRef.current) return;
        updateIncoming(data);
        if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('HustMess', { body: latest.current.usersById.get(data.callerId)?.name, tag: data.callId });
        }
      },
      'call:answered-elsewhere': ({ callId }) => {
        if (incomingRef.current?.callId === callId) updateIncoming(null);
      },
      'call:accepted': ({ callId }) => {
        const current = callRef.current;
        if (current?.callId !== callId || !current?.partnerId) return;
        sounds.stopRing();
        patchCall({ phase: 'active' });
        connect(callId, current.partnerId, { mic: true, cam: current.kind === 'video', screen: false }, (data) =>
          socket.emit('call:signal', { callId, data })
        ).offer();
        socket.emit('call:media', { callId, media: mediaRef.current });
      },
      'call:ended': ({ callId, status }: { callId: string; status: CallStatus }) => {
        if (incomingRef.current?.callId === callId) updateIncoming(null);
        const current = callRef.current;
        if (current?.callId !== callId) return;
        if (current.phase === 'ringing' && (status === 'rejected' || status === 'missed')) notice(t(`call_${status}`));
        sounds.callEnd();
        reset();
      },
      'call:signal': ({ callId, data }) => {
        if (callRef.current?.callId === callId) route(callId, data);
      },
      'call:media': ({ callId, media }) => patchPeer(callId, { media }),
      'meet:peer-joined': ({ conversationId, peerId, userId, media }) => {
        if (callRef.current?.mode !== 'meeting' || callRef.current.conversationId !== conversationId) return;
        connect(peerId, userId, media, (data) => socket.emit('meet:signal', { conversationId, to: peerId, data }));
      },
      'meet:signal': ({ conversationId, from, data }) => {
        if (callRef.current?.conversationId === conversationId) route(from, data);
      },
      'meet:media': ({ peerId, media }) => patchPeer(peerId, { media }),
      'meet:peer-left': ({ peerId }) => {
        connections.current.get(peerId)?.close();
        connections.current.delete(peerId);
        retune();
        setPeers((list) => list.filter((p) => p.peerId !== peerId));
      },
      'meet:removed': ({ conversationId }) => {
        if (callRef.current?.conversationId === conversationId) reset();
      },
      // The server ends calls of a dropped socket, so mirror that here
      disconnect: () => {
        updateIncoming(null);
        if (callRef.current) reset();
      },
    };
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
    return () => {
      Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
      const current = callRef.current;
      if (current?.mode === 'meeting') socket.emit('meet:leave', { conversationId: current.conversationId });
      else if (current?.callId) socket.emit('call:end', { callId: current.callId });
      sounds.stopRing();
      connections.current.forEach((p) => p.close());
      releaseMedia();
    };
  }, []);

  return {
    call,
    incoming,
    peers,
    media,
    preview,
    startCall,
    accept,
    decline,
    joinMeeting,
    hangUp,
    toggleMic,
    toggleCam,
    toggleScreen,
    roundTrip,
  };
}

const CallContext = createContext<ReturnType<typeof useCallsState>>(null!);
export const useCalls = () => useContext(CallContext);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const value = useCallsState();
  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}
