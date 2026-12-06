import React, { useState, useEffect, useRef } from 'react';
import { Conversation, User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  PhoneOff,
  Users,
  MessageSquare,
  Sparkles,
  Volume2,
} from 'lucide-react';

interface GroupMeetingModalProps {
  conversation: Conversation;
  currentUser: User | null;
  allUsers: User[];
  onClose: () => void;
}

export const GroupMeetingModal: React.FC<GroupMeetingModalProps> = ({
  conversation,
  currentUser,
  allUsers,
  onClose,
}) => {
  const { t } = useLanguage();
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string>(currentUser?.id || '');
  const [duration, setDuration] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  // Group participants from conversation
  const participants = conversation.members.map((m) => {
    const user = allUsers.find((u) => u.id === m.userId);
    return {
      userId: m.userId,
      user: user || {
        id: m.userId,
        name: 'Thành viên Bách Khoa',
        email: '',
        avatar:
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        status: 'online' as const,
      },
      isSelf: m.userId === currentUser?.id,
    };
  });

  // Call timer
  useEffect(() => {
    const timer = setInterval(() => setDuration((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  // Simulate active speaker cycle for collaborative feel
  useEffect(() => {
    const cycle = setInterval(() => {
      const randomIdx = Math.floor(Math.random() * participants.length);
      setActiveSpeakerId(participants[randomIdx].userId);
    }, 6000);
    return () => clearInterval(cycle);
  }, [participants]);

  // Request real user camera
  useEffect(() => {
    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.warn('[Group Meeting] Camera access error:', err);
      }
    }
    startCamera();

    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const toggleMic = () => {
    setIsMicMuted(!isMicMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = isMicMuted));
    }
  };

  const toggleVideo = () => {
    setIsVideoOff(!isVideoOff);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = isVideoOff));
    }
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      setIsScreenSharing(false);
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        setIsScreenSharing(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
        }
        screenStream.getVideoTracks()[0].onended = () => {
          setIsScreenSharing(false);
          if (localVideoRef.current && localStreamRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
        };
      } catch {
        // canceled
      }
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0f141c] text-white flex flex-col justify-between select-none">
      {/* Top Header */}
      <div className="p-4 flex items-center justify-between z-20 bg-gradient-to-b from-black/80 to-transparent">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <span>{conversation.name}</span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#B5121B] text-white">
              HUST SFU Conference
            </span>
          </h2>
          <p className="text-xs text-gray-400 flex items-center gap-2 mt-0.5">
            <span className="flex items-center gap-1 text-green-400">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              {formatTimer(duration)}
            </span>
            <span>•</span>
            <span>
              {participants.length} {t('participantsCount')}
            </span>
          </p>
        </div>
      </div>

      {/* Conference Grid */}
      <div className="flex-1 p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 overflow-y-auto items-center justify-center max-w-6xl mx-auto w-full">
        {participants.map((p) => {
          const isSpeaker = activeSpeakerId === p.userId;

          return (
            <div
              key={p.userId}
              className={`relative aspect-video bg-[#1a222f] rounded-2xl overflow-hidden border-2 transition-all flex items-center justify-center ${
                isSpeaker
                  ? 'border-[#B5121B] shadow-lg shadow-[#B5121B]/30'
                  : 'border-white/10'
              }`}
            >
              {p.isSelf ? (
                /* Self Local Video */
                isVideoOff ? (
                  <div className="flex flex-col items-center justify-center">
                    <img
                      src={p.user.avatar}
                      alt={p.user.name}
                      className="w-16 h-16 rounded-full object-cover border-2 border-white/20 mb-2"
                    />
                    <p className="text-xs text-gray-300 font-medium">{t('cameraOffLabel')}</p>
                  </div>
                ) : (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover -scale-x-100"
                  />
                )
              ) : (
                /* Remote Member Tile */
                <div className="flex flex-col items-center justify-center w-full h-full p-4 relative">
                  <img
                    src={p.user.avatar}
                    alt={p.user.name}
                    className="w-20 h-20 rounded-full object-cover border-2 border-white/20 mb-2 shadow-md"
                  />
                  {isSpeaker && (
                    <span className="absolute top-3 right-3 flex items-center gap-1 text-[10px] bg-[#B5121B] px-2 py-0.5 rounded-full text-white font-medium">
                      <Volume2 className="w-3 h-3" /> {t('speakingBadge')}
                    </span>
                  )}
                </div>
              )}

              {/* Name and mic status badge */}
              <div className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-black/60 backdrop-blur-xs px-2.5 py-1 rounded-lg text-xs">
                <span>{p.isSelf ? `${t('you')} (${p.user.name})` : p.user.name}</span>
                {p.isSelf && isMicMuted && <MicOff className="w-3 h-3 text-red-400 ml-1" />}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Controls */}
      <div className="p-5 flex items-center justify-center gap-4 z-20 bg-gradient-to-t from-black/90 to-transparent">
        <button
          onClick={toggleMic}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
            isMicMuted
              ? 'bg-red-500/20 text-red-400 border border-red-500/50'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={isMicMuted ? t('unmuteMic') : t('muteMic')}
        >
          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          onClick={toggleVideo}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
            isVideoOff
              ? 'bg-red-500/20 text-red-400 border border-red-500/50'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={isVideoOff ? t('turnOnCam') : t('turnOffCam')}
        >
          {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        <button
          onClick={toggleScreenShare}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
            isScreenSharing
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/40'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={isScreenSharing ? t('stopShareScreen') : t('shareScreen')}
        >
          <Monitor className="w-5 h-5" />
        </button>

        <button
          onClick={onClose}
          className="w-13 h-13 rounded-2xl bg-[#B5121B] hover:bg-[#8F0D16] text-white flex items-center justify-center shadow-lg shadow-[#B5121B]/40 active:scale-95 transition-all ml-2"
          title={t('leaveMeeting')}
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
