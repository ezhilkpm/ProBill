export type PortalToneKind = 'kitchen' | 'biller' | 'delivery';

const PORTAL_NOTES: Record<PortalToneKind, Array<{ freq: number; dur: number; delay: number }>> = {
  kitchen: [
    { freq: 783.99, dur: 0.14, delay: 0 },
    { freq: 1046.5, dur: 0.22, delay: 0.17 },
  ],
  biller: [
    { freq: 587.33, dur: 0.11, delay: 0 },
    { freq: 880.0, dur: 0.18, delay: 0.14 },
  ],
  delivery: [
    { freq: 659.25, dur: 0.12, delay: 0 },
    { freq: 783.99, dur: 0.12, delay: 0.15 },
    { freq: 1046.5, dur: 0.2, delay: 0.3 },
  ],
};

export function playPortalTone(kind: PortalToneKind): void {
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctx = g.AudioContext || g.webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    for (const n of PORTAL_NOTES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, ctx.currentTime + n.delay);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + n.delay);
      gain.gain.exponentialRampToValueAtTime(0.26, ctx.currentTime + n.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + n.delay + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + n.delay);
      osc.stop(ctx.currentTime + n.delay + n.dur + 0.02);
    }
  } catch {
    // Ignore browser autoplay restrictions
  }
}
