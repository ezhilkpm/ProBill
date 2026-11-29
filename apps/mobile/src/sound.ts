import { Platform, Vibration } from 'react-native';
import { createAudioPlayer } from 'expo-audio';

export type StatusToneKind = 'PREPARING' | 'READY' | 'SERVED' | 'BILLED' | 'PAID';

interface ToneNote {
  freq: number;
  ms: number;
}

const TONE_PATTERNS: Record<StatusToneKind, ToneNote[]> = {
  PREPARING: [{ freq: 523.25, ms: 130 }],
  READY: [
    { freq: 659.25, ms: 130 },
    { freq: 880.0, ms: 190 },
  ],
  SERVED: [{ freq: 783.99, ms: 150 }],
  BILLED: [
    { freq: 587.33, ms: 110 },
    { freq: 783.99, ms: 160 },
  ],
  PAID: [
    { freq: 587.33, ms: 90 },
    { freq: 783.99, ms: 90 },
    { freq: 1046.5, ms: 200 },
  ],
};

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_CHARS[(triplet >> 18) & 63];
    out += BASE64_CHARS[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_CHARS[(triplet >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[triplet & 63] : '=';
  }
  return out;
}

function buildWavDataUri(notes: ToneNote[]): string {
  const sampleRate = 8000;
  const gapSamples = Math.floor(sampleRate * 0.04);
  const totalSamples = notes.reduce(
    (sum, n) => sum + Math.floor((sampleRate * n.ms) / 1000) + gapSamples,
    0
  );
  const dataSize = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let sampleIdx = 0;
  for (const note of notes) {
    const count = Math.floor((sampleRate * note.ms) / 1000);
    for (let i = 0; i < count; i++) {
      const env = Math.min(1, i / 80, (count - i) / 80);
      const val = Math.sin((2 * Math.PI * note.freq * i) / sampleRate) * 0.45 * env;
      view.setInt16(44 + sampleIdx * 2, Math.floor(val * 32767), true);
      sampleIdx++;
    }
    sampleIdx += gapSamples;
  }

  return `data:audio/wav;base64,${bytesToBase64(new Uint8Array(buffer))}`;
}

const wavCache = new Map<StatusToneKind, string>();

function playWebAudio(notes: ToneNote[]): void {
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctx = g.AudioContext || g.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  let t = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + note.ms / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + note.ms / 1000 + 0.01);
    t += note.ms / 1000 + 0.04;
  }
}

export function playStatusTone(
  kind: StatusToneKind,
  options?: { toneEnabled?: boolean; vibrationEnabled?: boolean }
): void {
  const toneEnabled = options?.toneEnabled ?? true;
  const vibrationEnabled = options?.vibrationEnabled ?? true;
  const notes = TONE_PATTERNS[kind];

  if (Platform.OS === 'web') {
    if (!toneEnabled) return;
    try {
      playWebAudio(notes);
    } catch {
      // Ignore autoplay restrictions
    }
    return;
  }

  try {
    if (vibrationEnabled) {
      Vibration.vibrate(kind === 'READY' || kind === 'PAID' ? [0, 120, 70, 120] : 100);
    }
    if (!toneEnabled) return;
    let uri = wavCache.get(kind);
    if (!uri) {
      uri = buildWavDataUri(notes);
      wavCache.set(kind, uri);
    }
    const player = createAudioPlayer({ uri });
    player.play();
    setTimeout(() => {
      try {
        player.remove();
      } catch {
        // Ignore cleanup errors
      }
    }, 1500);
  } catch {
    // Fallback already vibrated
  }
}
