let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Unlock AudioContext on first user gesture (important on Android Chrome) */
export function unlockAudio(): void {
  getAudioContext();
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  startOffsetSec = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Clean subtle pluck when reaching bottom (< 90°) */
export function playBottomDepthCue(enabled: boolean): void {
  if (!enabled) return;
  playTone(392, 0.08, 'sine', 0.06, 0);
}

/** Crisp, pleasant two-note chime when a valid push-up rep is counted */
export function playRepSuccessChime(enabled: boolean): void {
  if (!enabled) return;
  playTone(587.33, 0.14, 'triangle', 0.12, 0); // D5
  playTone(880, 0.22, 'sine', 0.1, 0.065); // A5
}

/** Uplifting calm chord when completing a quest or push-up mission */
export function playMissionCompleteChime(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0.25, 'triangle', 0.11, 0); // C5
  playTone(659.25, 0.28, 'sine', 0.1, 0.08); // E5
  playTone(783.99, 0.35, 'sine', 0.1, 0.16); // G5
  playTone(1046.5, 0.55, 'sine', 0.09, 0.24); // C6
}

/** Subtle tap feedback when checking a quest */
export function playQuestTick(enabled: boolean): void {
  if (!enabled) return;
  playTone(659.25, 0.12, 'sine', 0.08, 0);
  playTone(987.77, 0.18, 'sine', 0.07, 0.05);
}

/** Safe light haptic vibration for supported Android devices */
export function triggerVibration(enabled: boolean, pattern: number | number[] = 25): void {
  if (!enabled || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore blocked vibration errors
    }
  }
}
