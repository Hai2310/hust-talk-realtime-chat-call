import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2 } from 'lucide-react';

interface VoiceMessagePlayerProps {
  audioUrl: string;
  isSender?: boolean;
}

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({
  audioUrl,
  isSender = false,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(audioUrl);
    audioRef.current = audio;

    audio.onloadedmetadata = () => {
      if (audio.duration && !isNaN(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime);
    };

    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [audioUrl]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.play().catch(console.warn);
      setIsPlaying(true);
    }
  };

  const cycleSpeed = () => {
    const nextRate = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const formatSeconds = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className={`flex items-center gap-3 p-2 rounded-xl max-w-xs ${
        isSender ? 'bg-[#8F0D16]/30 text-white' : 'bg-gray-100 text-[#18202B]'
      }`}
    >
      <button
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
          isSender
            ? 'bg-white text-[#B5121B] hover:scale-105'
            : 'bg-[#B5121B] text-white hover:bg-[#8F0D16]'
        }`}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      {/* Simulated Waveform & Progress */}
      <div className="flex-1 flex flex-col justify-center gap-1 min-w-[120px]">
        <div className="flex items-center gap-0.5 h-6">
          {[40, 70, 30, 90, 60, 45, 80, 50, 75, 35, 65, 85, 40, 55, 95, 30].map(
            (heightPercent, idx) => {
              const active = (idx / 16) * 100 <= progressPercent;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-full transition-all"
                  style={{
                    height: `${heightPercent}%`,
                    backgroundColor: active
                      ? isSender
                        ? '#ffffff'
                        : '#B5121B'
                      : isSender
                      ? 'rgba(255,255,255,0.4)'
                      : '#cbd5e1',
                  }}
                />
              );
            }
          )}
        </div>

        <div className="flex items-center justify-between text-[10px] font-medium opacity-80">
          <span>{formatSeconds(currentTime)}</span>
          <span>{formatSeconds(duration || 3)}</span>
        </div>
      </div>

      <button
        onClick={cycleSpeed}
        className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all ${
          isSender
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
        }`}
      >
        {playbackRate}x
      </button>
    </div>
  );
};
