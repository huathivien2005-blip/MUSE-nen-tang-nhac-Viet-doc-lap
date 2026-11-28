import { Track } from '../types/music';

const synthUrlCache = new Map<string, string>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates a deterministic, warm, multi-layered 24s WAV Blob in the browser
 * so audio playback never fails even if the backend stream or an external URL is unavailable.
 */
export function generateClientTrackWavBlob(
  trackId: string,
  bpm = 88,
  genre = 'Indie pop',
  mood = 'Lãng mạn'
): Blob {
  const safeBpm = Math.max(60, Math.min(160, Math.round(bpm || 88)));
  const sampleRate = 22050;
  const durationSec = 24;
  const numSamples = sampleRate * durationSec;
  const pcm = new Int16Array(numSamples);

  const seed = hashString(`${trackId}|${safeBpm}|${genre}|${mood}`);
  const rootMidi = 53 + (seed % 10);

  const minorMood = mood === 'Suy tư' || mood === 'Mưa rơi' || mood === 'Hoài niệm';
  const chords = minorMood
    ? [
        [0, 3, 7, 10],
        [8, 12, 15, 19],
        [5, 8, 12, 15],
        [7, 10, 14, 17],
      ]
    : [
        [0, 4, 7, 11],
        [5, 9, 12, 16],
        [9, 12, 16, 19],
        [7, 11, 14, 17],
      ];

  const pentatonic = minorMood ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 12, 14];
  const beatDuration = 60 / safeBpm;
  const barDuration = beatDuration * 4;
  const isRockOrRap = genre === 'Indie rock' || genre === 'Underground rap';
  const isLofiOrAcoustic = genre === 'Lo-fi chill' || genre === 'Acoustic sinh viên';

  let randState = (seed ^ 0x9e3779b9) >>> 0;
  const nextRand = () => {
    randState = (Math.imul(randState, 1664525) + 1013904223) >>> 0;
    return randState / 0xffffffff;
  };

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatFloat = t / beatDuration;
    const beatIdx = Math.floor(beatFloat);
    const beatPos = (beatFloat - beatIdx) * beatDuration;

    const barFloat = t / barDuration;
    const barIdx = Math.floor(barFloat);
    const barPos = (barFloat - barIdx) * barDuration;
    const chord = chords[barIdx % chords.length];

    // 1. Warm chord pad
    let pad = 0;
    const padEnv = Math.min(1, barPos / 0.14) * Math.exp(-barPos * (isLofiOrAcoustic ? 0.55 : 0.42));
    for (let c = 0; c < chord.length; c++) {
      const freq = midiToFreq(rootMidi + chord[c]);
      const vibrato = 1 + 0.0018 * Math.sin(2 * Math.PI * 3.5 * t + c);
      pad += Math.sin(2 * Math.PI * freq * vibrato * t) * (c === 0 ? 0.34 : 0.2);
    }
    pad *= padEnv * 0.28;

    // 2. Melodic pluck synced to 8th notes
    const eighthDuration = beatDuration / 2;
    const eighthFloat = t / eighthDuration;
    const eighthIdx = Math.floor(eighthFloat);
    const eighthPos = (eighthFloat - eighthIdx) * eighthDuration;

    const notePatternIdx = (seed + eighthIdx * 3 + Math.floor(eighthIdx / 4)) % pentatonic.length;
    const playPluck = (seed + eighthIdx) % 5 !== 0;
    let melody = 0;
    if (playPluck) {
      const melFreq = midiToFreq(rootMidi + 12 + pentatonic[notePatternIdx]);
      const pluckEnv = Math.min(1, eighthPos / 0.012) * Math.exp(-eighthPos * 5.2);
      melody =
        (Math.sin(2 * Math.PI * melFreq * t) * 0.72 +
          Math.sin(2 * Math.PI * melFreq * 2 * t) * 0.22) *
        pluckEnv *
        0.26;
    }

    // 3. Sub-bass root
    const halfBarPos = barPos % (beatDuration * 2);
    const bassFreq = midiToFreq(rootMidi - 12 + chord[0]);
    const bassEnv = Math.min(1, halfBarPos / 0.02) * Math.exp(-halfBarPos * 1.4);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.24;

    // 4. Subtle kick & brushed snare
    let drums = 0;
    const beatInBar = beatIdx % 4;
    if (beatInBar === 0 || (isRockOrRap && beatInBar === 2)) {
      const kickFreq = 52 + 75 * Math.exp(-beatPos * 38);
      const kickEnv = Math.exp(-beatPos * 16);
      drums += Math.sin(2 * Math.PI * kickFreq * beatPos) * kickEnv * (isRockOrRap ? 0.28 : 0.16);
    }
    if (beatInBar === 1 || beatInBar === 3) {
      const snareEnv = Math.exp(-beatPos * 26);
      drums += (nextRand() * 2 - 1) * snareEnv * (isRockOrRap ? 0.14 : 0.06);
    }

    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = Math.min(1, (durationSec - t) / 0.4);
    const mixed = Math.tanh((pad + melody + bass + drums) * 1.15) * fadeIn * fadeOut;

    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(mixed * 26000)));
  }

  const dataSize = pcm.length * 2;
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

  new Int16Array(buffer, 44).set(pcm);

  return new Blob([buffer], { type: 'audio/wav' });
}

export function getClientSynthesizedAudioUrl(track: Pick<Track, 'id' | 'bpm' | 'genre' | 'mood'>): string {
  const key = `${track.id}|${track.bpm || 88}|${track.genre}|${track.mood}`;
  const existing = synthUrlCache.get(key);
  if (existing) return existing;

  const blob = generateClientTrackWavBlob(track.id, track.bpm, track.genre, track.mood);
  const url = URL.createObjectURL(blob);

  if (synthUrlCache.size > 30) {
    const firstKey = synthUrlCache.keys().next().value;
    if (firstKey) {
      const oldUrl = synthUrlCache.get(firstKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      synthUrlCache.delete(firstKey);
    }
  }
  synthUrlCache.set(key, url);
  return url;
}
