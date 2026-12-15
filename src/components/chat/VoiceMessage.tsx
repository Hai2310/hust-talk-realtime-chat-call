import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { duration } from '../../lib/format';
import { cx } from '../ui';

export function VoiceMessage({ url, length, mine }: { url: string; length?: number; mine: boolean }) {
  const { t } = useLanguage();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [total, setTotal] = useState(length || 0);
  const [rate, setRate] = useState(1);

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = rate;
  }, [rate, playing]);

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(console.warn);
    else el.pause();
  };

  return (
    <div className="flex w-60 max-w-full items-center gap-2.5 py-0.5">
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        // MediaRecorder webm files report Infinity; keep the recorded length then
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setTotal(e.currentTarget.duration)}
        onEnded={() => setAt(0)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={t('voiceMessage')}
        className={cx('flex size-9 shrink-0 items-center justify-center rounded-full', mine ? 'bg-white text-red' : 'bg-red text-white')}
      >
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
      </button>
      <input
        type="range"
        min={0}
        max={total || 1}
        step={0.1}
        value={Math.min(at, total || 1)}
        onChange={(e) => {
          if (audio.current) audio.current.currentTime = Number(e.target.value);
        }}
        aria-label={t('voiceMessage')}
        className={cx('h-1 min-w-0 flex-1', mine ? 'accent-white' : 'accent-red')}
      />
      <span className="text-xs tabular-nums">{duration(playing || at ? at : total)}</span>
      <button
        type="button"
        onClick={() => setRate(rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1)}
        className={cx('w-9 shrink-0 rounded-md py-0.5 text-xs font-semibold', mine ? 'bg-white/20' : 'bg-white')}
      >
        {rate}×
      </button>
    </div>
  );
}
