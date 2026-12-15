import { useEffect, useRef, useState } from 'react';
import { Maximize, Mic, MicOff, Minimize2, Maximize2, MonitorUp, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useApp } from '../../state/store';
import { useCalls, type RemotePeer } from '../../state/calls';
import { watchVolume } from '../../services/webrtc';
import { conversationTitle, duration } from '../../lib/format';
import { cx, Logo, UserAvatar } from '../ui';
import type { User } from '../../types';

function useSrc(stream: MediaStream | null) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  });
  return ref;
}

/** Nested gate arches that open wider as the person speaks. */
/** The emblem behind a voice-only tile; it swells a little with the speaker's voice. */
function Emblem({ level }: { level: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
      <Logo
        className="h-[78%] transition-[transform,opacity] duration-150 ease-out"
        style={{ opacity: 0.14 + level * 0.3, transform: `scale(${1 + level * 0.1})` }}
      />
    </div>
  );
}

function Tile({ peer, user, compact }: { peer: RemotePeer; user?: User; compact?: boolean }) {
  const { t } = useLanguage();
  const video = useSrc(peer.stream);
  const [level, setLevel] = useState(0);
  const showVideo = peer.media.cam || peer.media.screen;

  const trackCount = peer.stream.getAudioTracks().length;
  useEffect(() => watchVolume(peer.stream, setLevel), [peer.stream, trackCount]);

  return (
    <div
      className={cx(
        'relative flex min-h-0 items-center justify-center overflow-hidden rounded-2xl bg-red-deep',
        level > 0.18 && 'ring-3 ring-gold'
      )}
    >
      {/* Always mounted: this element also plays the audio */}
      <video
        ref={video}
        autoPlay
        playsInline
        className={cx('absolute inset-0 size-full', peer.media.screen ? 'object-contain bg-black' : 'object-cover', !showVideo && 'opacity-0')}
      />
      {!showVideo && (
        <>
          <Emblem level={level} />
          <div className="relative flex flex-col items-center gap-3 text-center">
            <UserAvatar user={user} size={compact ? 52 : 112} />
          </div>
        </>
      )}
      <div className="absolute bottom-2 left-2 flex max-w-[90%] items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1 text-[13px] text-white">
        <span className="truncate">{user?.name}</span>
        {!peer.media.mic && <MicOff className="size-3.5 shrink-0" />}
        {peer.state !== 'connected' && <span className="shrink-0 text-white/70">{t('connecting')}…</span>}
      </div>
    </div>
  );
}

function Control({ on, label, onClick, children, danger }: { on?: boolean; label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx(
        'flex size-12 items-center justify-center rounded-full transition-[background-color,transform] active:scale-95 sm:size-14',
        danger ? 'w-18 bg-red text-white hover:bg-[#d51d28] sm:w-20' : on ? 'bg-white text-ink' : 'bg-white/14 text-white hover:bg-white/24'
      )}
    >
      {children}
    </button>
  );
}

/** Mounted per call, so its view state starts fresh every time. */
export function CallScreen() {
  const { call } = useCalls();
  return call ? <CallWindow key={call.conversationId} /> : null;
}

function CallWindow() {
  const { t } = useLanguage();
  const { me, usersById, conversations, activeId, tab } = useApp();
  const { call, peers, media, preview, hangUp, toggleMic, toggleCam, toggleScreen, roundTrip } = useCalls();
  const [minimized, setMinimized] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rtt, setRtt] = useState<number | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const self = useSrc(preview);

  useEffect(() => {
    const timer = setInterval(async () => {
      setNow(Date.now());
      setRtt(await roundTrip().catch(() => null));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Navigating elsewhere during a call tucks it into the corner
  const place = useRef(`${tab}:${activeId}`);
  useEffect(() => {
    if (place.current !== `${tab}:${activeId}`) setMinimized(true);
    place.current = `${tab}:${activeId}`;
  }, [tab, activeId]);

  if (!call) return null;

  const conv = conversations.find((c) => c.id === call.conversationId);
  const partner = usersById.get(call.partnerId || '');
  const title = call.mode === 'meeting' && conv ? conversationTitle(conv, me.id, usersById) : partner?.name || '';
  const status =
    call.phase === 'ringing'
      ? t('ringing')
      : !call.connectedAt
        ? t('connecting')
        : peers.some((p) => p.state === 'disconnected')
          ? t('weakConnection')
          : duration((now - call.connectedAt) / 1000);
  const canShare = !!navigator.mediaDevices?.getDisplayMedia;
  const tiles = peers.length;

  return (
    <div
      ref={container}
      role="dialog"
      aria-label={title}
      className={cx(
        'z-50 flex flex-col overflow-hidden bg-night text-white',
        minimized
          ? 'fixed right-3 bottom-20 h-60 w-72 rounded-2xl shadow-pop min-[900px]:bottom-3'
          : 'fixed inset-0'
      )}
    >
      <header className={cx('flex items-center gap-3', minimized ? 'py-1 pr-1 pl-3' : 'px-4 py-3')}>
        <div className="min-w-0 flex-1">
          <h2 className={cx('truncate font-semibold', minimized ? 'text-[13px]' : 'text-lg')}>{title}</h2>
          <p className="text-[13px] text-white/70 tabular-nums">
            {status}
            {!minimized && call.mode === 'direct' && call.connectedAt && rtt !== null && <span className="ml-3">{rtt} ms</span>}
          </p>
        </div>
        {!minimized && (
          <button type="button" className="icon-btn !text-white hover:!bg-white/12" onClick={() => container.current?.requestFullscreen?.()} aria-label={t('fullscreen')}>
            <Maximize className="size-5" />
          </button>
        )}
        <button
          type="button"
          className="icon-btn !text-white hover:!bg-white/12"
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen();
            setMinimized(!minimized);
          }}
          aria-label={minimized ? t('expand') : t('minimize')}
        >
          {minimized ? <Maximize2 className="size-4" /> : <Minimize2 className="size-5" />}
        </button>
      </header>

      <div className={cx('relative min-h-0 flex-1', minimized ? 'px-1' : 'px-3 sm:px-4')}>
        {tiles === 0 ? (
          <div className="relative flex h-full items-center justify-center overflow-hidden rounded-2xl bg-red-deep">
            <Emblem level={0} />
            <div className="relative flex flex-col items-center gap-3 text-center">
              {call.mode === 'direct' ? <UserAvatar user={partner} size={minimized ? 52 : 120} /> : <p className="px-4">{t('waitingOthers')}</p>}
            </div>
          </div>
        ) : (
          <div
            className={cx(
              'grid h-full auto-rows-fr gap-2',
              tiles === 1 || minimized ? 'grid-cols-1' : tiles <= 4 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'
            )}
          >
            {peers.map((p) => (
              <Tile key={p.peerId} peer={p} user={usersById.get(p.userId)} compact={minimized || tiles > 4} />
            ))}
          </div>
        )}

        {preview && !minimized && (
          <video
            ref={self}
            autoPlay
            playsInline
            muted
            className={cx(
              'absolute right-6 bottom-3 aspect-video w-32 rounded-xl border-2 border-white/80 bg-black object-cover shadow-pop sm:w-52',
              !media.screen && '-scale-x-100'
            )}
          />
        )}
      </div>

      <div className={cx('flex items-center justify-center gap-3', minimized ? 'scale-75 py-0' : 'py-4 pb-[max(1rem,env(safe-area-inset-bottom))]')}>
        <Control on={!media.mic} label={media.mic ? t('muteMic') : t('unmuteMic')} onClick={toggleMic}>
          {media.mic ? <Mic className="size-6" /> : <MicOff className="size-6" />}
        </Control>
        <Control on={!media.cam} label={media.cam ? t('camOff') : t('camOn')} onClick={toggleCam}>
          {media.cam ? <Video className="size-6" /> : <VideoOff className="size-6" />}
        </Control>
        {canShare && !minimized && (
          <Control on={media.screen} label={media.screen ? t('stopShare') : t('shareScreen')} onClick={toggleScreen}>
            <MonitorUp className="size-6" />
          </Control>
        )}
        <Control danger label={call.mode === 'meeting' ? t('leaveMeeting') : t('hangUp')} onClick={hangUp}>
          <PhoneOff className="size-6" />
        </Control>
      </div>
    </div>
  );
}

export function IncomingCall() {
  const { t } = useLanguage();
  const { usersById } = useApp();
  const { incoming, accept, decline } = useCalls();
  if (!incoming) return null;
  const caller = usersById.get(incoming.callerId);

  return (
    <div role="alertdialog" aria-label={caller?.name} className="fixed inset-0 z-60 flex items-center justify-center bg-[#28090c]/60 p-4">
      <div className="rise w-full max-w-xs overflow-hidden rounded-3xl bg-white text-center shadow-pop">
        <div className="relative flex h-44 items-end justify-center bg-red pb-5">
          <Emblem level={0.4} />
          <div className="relative rounded-full ring-4 ring-white">
            <UserAvatar user={caller} size={88} />
          </div>
        </div>
        <div className="px-6 pt-4 pb-6">
          <p className="text-xl font-bold">{caller?.name}</p>
          <p className="text-sm text-muted">{t(incoming.kind === 'video' ? 'incomingVideo' : 'incomingAudio')}</p>
          <div className="mt-6 flex gap-3">
            <button type="button" className="btn btn-soft h-12 flex-1" onClick={decline}>
              <PhoneOff className="size-5 text-red" /> {t('decline')}
            </button>
            <button type="button" autoFocus className="btn h-12 flex-1 bg-ok text-white" onClick={accept}>
              <Phone className="size-5" /> {t('accept')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
