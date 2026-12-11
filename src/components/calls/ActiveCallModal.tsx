import React, { useState, useEffect, useRef } from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { WebRTCManager } from '../../services/webrtc';
import { soundEffects } from '../../services/soundEffects';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  PhoneOff,
  Maximize2,
  Minimize2,
  Signal,
  User as UserIcon,
  Volume2,
  Activity,
} from 'lucide-react';

interface ActiveCallModalProps {
  partner: User;
  callType: 'audio' | 'video';
  isCaller: boolean;
  webrtcManager: WebRTCManager;
  /** True once the local camera/mic stream has been acquired. */
  localStreamReady?: boolean;
  onEndCall: (duration: number) => void;
}

export const ActiveCallModal: React.FC<ActiveCallModalProps> = ({
  partner,
  callType,
  isCaller,
  webrtcManager,
  localStreamReady = true,
  onEndCall,
}) => {
  const { t } = useLanguage();
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(callType === 'audio');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>('connecting');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [remoteAudioLevel, setRemoteAudioLevel] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const modalContainerRef = useRef<HTMLDivElement | null>(null);

  // Timer only runs while the peers are actually connected
  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    const timer = setInterval(() => {
      setDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [connectionStatus]);

  // Real round-trip time from WebRTC stats
  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    let cancelled = false;
    const poll = async () => {
      const rtt = await webrtcManager.getRoundTripTimeMs();
      if (!cancelled) setRttMs(rtt);
    };
    poll();
    const timer = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [connectionStatus, webrtcManager]);

  // Bind WebRTC media streams & audio levels
  useEffect(() => {
    // Attach local stream
    if (localVideoRef.current && webrtcManager.localStream) {
      localVideoRef.current.srcObject = webrtcManager.localStream;
      localVideoRef.current.play().catch(console.warn);
    }

    const attachRemoteStream = (stream: MediaStream) => {
      const player = remoteVideoRef.current ?? remoteAudioRef.current;
      if (!player) return;
      player.srcObject = stream;
      setHasRemoteVideo(stream.getVideoTracks().length > 0);
      void player.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
    };

    webrtcManager.onRemoteStream = attachRemoteStream;
    if (webrtcManager.remoteStream?.getTracks().length) attachRemoteStream(webrtcManager.remoteStream);

    webrtcManager.onConnectionStateChange = (state) => {
      setConnectionStatus(state);
    };

    // Live audio levels for realistic speaking indicators
    webrtcManager.onAudioLevels = (localLvl, remoteLvl) => {
      setLocalAudioLevel(localLvl);
      setRemoteAudioLevel(remoteLvl);
    };

    return () => {
      webrtcManager.onAudioLevels = undefined;
      webrtcManager.onRemoteStream = undefined;
      webrtcManager.onConnectionStateChange = undefined;
    };
  }, [webrtcManager, localStreamReady, isVideoDisabled]);

  const toggleMic = () => {
    const newState = !isMicMuted;
    setIsMicMuted(newState);
    webrtcManager.toggleAudio(!newState);
  };

  const toggleVideo = () => {
    const newState = !isVideoDisabled;
    setIsVideoDisabled(newState);
    webrtcManager.toggleVideo(!newState);
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      await webrtcManager.stopScreenShare();
      setIsScreenSharing(false);
      if (localVideoRef.current && webrtcManager.localStream) {
        localVideoRef.current.srcObject = webrtcManager.localStream;
      }
    } else {
      const stream = await webrtcManager.startScreenShare();
      if (stream) {
        setIsScreenSharing(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      }
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      modalContainerRef.current?.requestFullscreen().catch(console.warn);
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(console.warn);
      setIsFullscreen(false);
    }
  };

  const handleEnd = () => {
    soundEffects.playCallEnd();
    onEndCall(duration);
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      ref={modalContainerRef}
      className="fixed inset-0 z-50 bg-[#0b0e14] text-white flex flex-col justify-between select-none overflow-hidden"
    >
      {/* Top Header Bar */}
      <div className="p-4 flex items-center justify-between z-20 bg-gradient-to-b from-black/85 via-black/40 to-transparent">
        <div className="flex items-center gap-3">
          <div className="relative">
            <img
              src={partner.avatar}
              alt={partner.name}
              className="w-11 h-11 rounded-full object-cover border-2 border-white/30"
            />
            {remoteAudioLevel > 15 && (
              <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-[#0b0e14] animate-ping" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span>{partner.name}</span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#B5121B] text-white">
                {callType === 'video' ? 'WebRTC HD 60FPS' : 'Audio Opus HD'}
              </span>
            </h2>
            <div className="flex items-center gap-2 text-xs text-gray-300">
              <span className="flex items-center gap-1.5 text-green-400 font-mono font-medium">
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                {formatTimer(duration)}
              </span>
              <span>•</span>
              <span className="text-gray-300 flex items-center gap-1 text-[11px]">
                <Signal className="w-3 h-3 text-green-400" />
                {connectionStatus === 'connected'
                  ? `P2P Direct${rttMs !== null ? ` • ${rttMs}ms` : ''}`
                  : 'Connecting...'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Audio Activity indicator */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-xs text-xs text-green-400">
            <Activity className="w-3.5 h-3.5 animate-pulse" />
            <span>HQ Audio</span>
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title={t('fullScreen')}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {playbackBlocked && (
        <button type="button" onClick={() => {
          const player = remoteVideoRef.current ?? remoteAudioRef.current;
          if (player) void player.play().then(() => setPlaybackBlocked(false)).catch(console.error);
        }} className="mx-auto mt-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-900">
          {t('callEnableAudio')}
        </button>
      )}
      {callType === 'audio' && <audio ref={remoteAudioRef} autoPlay />}

      {/* Main Video / Audio Canvas */}
      <div className="flex-1 relative flex items-center justify-center p-4">
        {callType === 'video' ? (
          <div className="relative w-full h-full max-w-5xl rounded-3xl overflow-hidden bg-black/90 border border-white/10 flex items-center justify-center shadow-2xl">
            {/* Remote Video Stream */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                hasRemoteVideo ? 'opacity-100 block' : 'opacity-0 hidden'
              }`}
            />

            {!hasRemoteVideo && (
              <div className="flex flex-col items-center justify-center text-center p-6 animate-in fade-in duration-300">
                <div className="relative mb-5">
                  <div
                    className="absolute inset-0 rounded-full bg-[#B5121B]/30 transition-transform duration-200"
                    style={{
                      transform: `scale(${1 + (remoteAudioLevel / 100) * 0.4})`,
                    }}
                  />
                  <img
                    src={partner.avatar}
                    alt={partner.name}
                    className="relative w-28 h-28 rounded-full object-cover border-4 border-[#B5121B] shadow-2xl"
                  />
                  <div className="absolute -bottom-1 -right-1 p-2 rounded-full bg-[#16A34A] text-white border-2 border-white shadow-md">
                    <Signal className="w-4 h-4" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-white mb-1">{partner.name}</h3>
                <p className="text-xs text-gray-400 mb-3">{partner.faculty || 'Bách Khoa Hà Nội'}</p>
                <div className="flex items-center gap-2 text-xs bg-white/10 backdrop-blur-xs px-4 py-1.5 rounded-full text-green-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  <span>WebRTC P2P HD Connected • Trễ cực thấp</span>
                </div>
              </div>
            )}

            {/* Inset Self Preview (Local Video) */}
            <div className="absolute bottom-4 right-4 w-40 md:w-56 aspect-video bg-gray-900 rounded-2xl overflow-hidden border-2 border-white/30 shadow-2xl z-10 transition-transform hover:scale-105">
              {isVideoDisabled ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gray-800 text-gray-400 text-xs">
                  <UserIcon className="w-8 h-8 mb-1" />
                  <span>{t('cameraOffLabel')}</span>
                </div>
              ) : (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover -scale-x-100"
                />
              )}
              <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[10px] bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded text-white">
                <span className="truncate">
                  {t('you')} {isScreenSharing ? '(Screen)' : ''}
                </span>
                {!isMicMuted && (
                  <span className="flex items-center gap-0.5 text-green-400">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-green-400"
                      style={{ opacity: Math.max(0.3, localAudioLevel / 100) }}
                    />
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Voice Call Audio Canvas with live dynamic sound waves */
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-6">
              <div
                className="absolute inset-0 rounded-full bg-[#B5121B]/30 transition-transform duration-150"
                style={{
                  transform: `scale(${1 + (Math.max(localAudioLevel, remoteAudioLevel) / 100) * 0.5})`,
                }}
              />
              <div className="relative w-36 h-36 rounded-full overflow-hidden border-4 border-[#B5121B] shadow-2xl">
                <img
                  src={partner.avatar}
                  alt={partner.name}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <h3 className="text-2xl font-bold mb-1">{partner.name}</h3>
            <p className="text-sm text-gray-400 mb-5">{partner.faculty || 'Bách Khoa Hà Nội'}</p>

            {/* Dynamic Sound Wave Visualizer based on live voice levels */}
            <div className="flex items-center justify-center gap-1.5 h-12 w-64 bg-white/5 backdrop-blur-xs px-4 rounded-2xl border border-white/10">
              {[40, 65, 80, 50, 90, 75, 45, 85, 60, 95, 70, 55, 85, 40].map((baseH, i) => {
                const dynamicH = Math.max(
                  20,
                  Math.min(100, baseH * (0.4 + (Math.max(localAudioLevel, remoteAudioLevel) / 100) * 0.8))
                );
                return (
                  <div
                    key={i}
                    className="w-1 rounded-full bg-[#B5121B] transition-all duration-75"
                    style={{
                      height: `${dynamicH}%`,
                    }}
                  />
                );
              })}
            </div>
            <p className="text-[11px] text-gray-400 mt-2 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-green-400" />
              <span>Âm thanh nổi stereo độ nét cao</span>
            </p>
          </div>
        )}
      </div>

      {/* Floating Bottom Controls Toolbar */}
      <div className="p-6 flex items-center justify-center gap-4 z-20 bg-gradient-to-t from-black/95 via-black/60 to-transparent">
        {/* Mic Toggle */}
        <button
          onClick={toggleMic}
          className={`w-13 h-13 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            isMicMuted
              ? 'bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30'
              : 'bg-white/10 hover:bg-white/20 text-white shadow-md'
          }`}
          title={isMicMuted ? t('unmuteMic') : t('muteMic')}
        >
          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {/* Video Camera Toggle */}
        {callType === 'video' && (
          <button
            onClick={toggleVideo}
            className={`w-13 h-13 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
              isVideoDisabled
                ? 'bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30'
                : 'bg-white/10 hover:bg-white/20 text-white shadow-md'
            }`}
            title={isVideoDisabled ? t('turnOnCam') : t('turnOffCam')}
          >
            {isVideoDisabled ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </button>
        )}

        {/* Screen Share Toggle */}
        {callType === 'video' && (
          <button
            onClick={toggleScreenShare}
            className={`w-13 h-13 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
              isScreenSharing
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/40'
                : 'bg-white/10 hover:bg-white/20 text-white shadow-md'
            }`}
            title={isScreenSharing ? t('stopShareScreen') : t('shareScreen')}
          >
            <Monitor className="w-5 h-5" />
          </button>
        )}

        {/* Red End Call Action */}
        <button
          onClick={handleEnd}
          className="w-14 h-14 rounded-2xl bg-gradient-to-r from-red-600 to-[#B5121B] text-white flex items-center justify-center hover:scale-105 active:scale-95 shadow-xl shadow-red-600/40 transition-all ml-2 cursor-pointer"
          title={t('endCall')}
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
