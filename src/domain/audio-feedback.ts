/**
 * Короткие звуковые сигналы (§6, Ф9): нативный WebAudio, без ассетов и
 * зависимостей. Контекст создаётся лениво при первом вызове (правила автоплея);
 * в окружениях без AudioContext функция — no-op и не бросает.
 */
export type FeedbackKind = 'click' | 'confirm' | 'warn' | 'error';

export interface ToneSpec {
  freq: number;
  type: 'sine' | 'triangle';
  ms: number;
}

export const TONES: Record<FeedbackKind, ToneSpec> = {
  click: { freq: 660, type: 'sine', ms: 60 },
  confirm: { freq: 880, type: 'sine', ms: 120 },
  warn: { freq: 440, type: 'triangle', ms: 160 },
  error: { freq: 220, type: 'triangle', ms: 220 },
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

/** Master-гейн всего звука (§8.7): mute глушит все сигналы разом. */
export function setMuted(next: boolean): void {
  muted = next;
  if (master) master.gain.value = next ? 0 : 1;
}

export function isMuted(): boolean {
  return muted;
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  return ctx;
}

export function playFeedback(kind: FeedbackKind): void {
  if (muted) return;
  const spec = TONES[kind];
  const audio = ensureContext();
  if (!audio || !master) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = spec.type;
  osc.frequency.value = spec.freq;
  const now = audio.currentTime;
  const end = now + spec.ms / 1000;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain);
  gain.connect(master);
  osc.start();
  osc.stop(end + 0.02);
}