// Small synthesised chimes (no audio assets).
const KEY = 'hustmess_sound';

let context: AudioContext | null = null;
let ringTimer: ReturnType<typeof setInterval> | null = null;

export const soundSetting = {
  get on() {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch {
      return true;
    }
  },
  set(on: boolean) {
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // ignore
    }
  },
};

function tone(notes: number[], step: number, volume: number) {
  if (!soundSetting.on) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    notes.forEach((frequency, i) => {
      const start = context!.currentTime + i * step;
      const osc = context!.createOscillator();
      const gain = context!.createGain();
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + step * 1.8);
      osc.connect(gain).connect(context!.destination);
      osc.start(start);
      osc.stop(start + step * 1.8);
    });
  } catch {
    // audio is optional
  }
}

function loop(play: () => void, every: number) {
  sounds.stopRing();
  play();
  ringTimer = setInterval(play, every);
}

export const sounds = {
  message: () => tone([587, 880], 0.09, 0.06),
  callEnd: () => tone([440, 330], 0.15, 0.08),
  /** Incoming call. */
  ring: () => loop(() => tone([523, 659, 784, 659], 0.18, 0.1), 2200),
  /** Outgoing call waiting for an answer. */
  ringback: () => loop(() => tone([440, 440], 0.4, 0.04), 3000),
  stopRing() {
    if (ringTimer) clearInterval(ringTimer);
    ringTimer = null;
  },
};
