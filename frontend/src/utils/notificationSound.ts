/**
 * Short, quiet notification chime synthesized with the Web Audio API (no audio
 * asset to load). Browser autoplay rules are respected: audio is only unlocked
 * after the user has interacted with the page, and the sound is skipped
 * silently when the browser does not allow playback.
 */

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let unlocked = false;
let lastPlayedAt = 0;
const MIN_INTERVAL_MS = 4000;
const PLAYED_KEY = 'ws_played_sounds';

const getCtor = (): AudioCtor | null => {
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
};

/** Registers one-time listeners that unlock audio on the first user gesture. */
export const initNotificationSound = () => {
  if (unlocked || typeof window === 'undefined') return;
  const unlock = () => {
    const Ctor = getCtor();
    if (!Ctor) return;
    try {
      ctx = ctx ?? new Ctor();
      void ctx.resume().then(() => {
        unlocked = ctx?.state === 'running';
      });
    } catch {
      // Audio not supported
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
};

const alreadyPlayed = (key?: string): boolean => {
  if (!key) return false;
  try {
    const played: string[] = JSON.parse(sessionStorage.getItem(PLAYED_KEY) ?? '[]');
    if (played.includes(key)) return true;
    sessionStorage.setItem(PLAYED_KEY, JSON.stringify([...played.slice(-49), key]));
  } catch {
    // ignore storage errors
  }
  return false;
};

/**
 * Plays the chime at most once per key (e.g. a notification id) and never
 * more often than every few seconds, so bursts of events are not disruptive.
 */
export const playNotificationSound = (options: { enabled: boolean; key?: string }) => {
  if (!options.enabled || !unlocked || !ctx || ctx.state !== 'running') return;
  if (alreadyPlayed(options.key)) return;
  const now = Date.now();
  if (now - lastPlayedAt < MIN_INTERVAL_MS) return;
  lastPlayedAt = now;

  try {
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    gain.connect(ctx.destination);
    [880, 1318.5].forEach((freq, i) => {
      const osc = ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.12);
      osc.connect(gain);
      osc.start(t + i * 0.12);
      osc.stop(t + 0.45);
    });
  } catch {
    // Playback not permitted
  }
};

export const isSoundUnlocked = () => unlocked;

let activeReminderTimer: number | null = null;
let activeReminderTimeout: number | null = null;

const playSingleAlarmChime = () => {
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  if (ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    gain.connect(ctx.destination);
    [784, 987.77, 1174.66].forEach((freq, i) => {
      const osc = ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.14);
      osc.connect(gain);
      osc.start(t + i * 0.14);
      osc.stop(t + 0.65);
    });
  } catch {
    // Playback not permitted
  }
};

export const stopContinuousReminderSound = () => {
  if (activeReminderTimer !== null) {
    window.clearInterval(activeReminderTimer);
    activeReminderTimer = null;
  }
  if (activeReminderTimeout !== null) {
    window.clearTimeout(activeReminderTimeout);
    activeReminderTimeout = null;
  }
};

/**
 * Plays a continuous checkout reminder chime for 30 seconds (default) or until
 * stopContinuousReminderSound() is called manually by the user.
 */
export const startContinuousReminderSound = (options: {
  enabled: boolean;
  durationMs?: number;
  onStopped?: () => void;
}) => {
  stopContinuousReminderSound();
  if (!options.enabled || typeof window === 'undefined') {
    options.onStopped?.();
    return;
  }
  const Ctor = getCtor();
  if (!ctx && Ctor) {
    try {
      ctx = new Ctor();
    } catch {
      // ignore
    }
  }
  playSingleAlarmChime();
  activeReminderTimer = window.setInterval(playSingleAlarmChime, 2000);
  const duration = options.durationMs ?? 30_000;
  activeReminderTimeout = window.setTimeout(() => {
    stopContinuousReminderSound();
    options.onStopped?.();
  }, duration);
};
