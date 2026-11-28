/**
 * Deterministic Multi-Track Compositional Audio Synthesizer for MUSE.
 * Generates a unique, multi-section (Verse + Chorus) musical composition
 * for every trackId with distinct keys, scales, chord progressions,
 * rhythmic grooves, melodic contours, and genre-authentic timbres.
 */

const SAMPLE_RATE = 22050;
const SIN_TABLE_SIZE = 2048;
const SIN_TABLE = new Float32Array(SIN_TABLE_SIZE);
for (let i = 0; i < SIN_TABLE_SIZE; i++) {
  SIN_TABLE[i] = Math.sin((2 * Math.PI * i) / SIN_TABLE_SIZE);
}

function fastSin(radians: number): number {
  const norm = (radians / (2 * Math.PI)) % 1;
  const wrapped = norm < 0 ? norm + 1 : norm;
  const idx = (wrapped * SIN_TABLE_SIZE) | 0;
  return SIN_TABLE[idx];
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed || 123456789;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIDI_FREQ_TABLE = new Float32Array(128);
for (let m = 0; m < 128; m++) {
  MIDI_FREQ_TABLE[m] = 440 * Math.pow(2, (m - 69) / 12);
}

function midiToFreq(midi: number): number {
  const clamped = midi < 0 ? 0 : midi > 126.99 ? 126.99 : midi;
  const lo = clamped | 0;
  const frac = clamped - lo;
  if (frac === 0) return MIDI_FREQ_TABLE[lo];
  return MIDI_FREQ_TABLE[lo] + (MIDI_FREQ_TABLE[lo + 1] - MIDI_FREQ_TABLE[lo]) * frac;
}

type ArrangementStyle =
  | 'acoustic-guitar'
  | 'indie-pop-synth'
  | 'dream-pop-shimmer'
  | 'lofi-rhodes'
  | 'underground-boom'
  | 'indie-rock-drive'
  | 'folk-tranh-sao'
  | 'ambient-underscore';

interface MelodyNote {
  startStep: number;
  lengthSteps: number;
  midi: number;
  velocity: number;
  slideFromMidi?: number;
}

interface ChordBar {
  intervals: number[]; // relative to rootMidi
  bassOffset: number;
}

const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  vnPentMajor: [0, 2, 4, 7, 9],
  vnPentMinor: [0, 3, 5, 7, 10],
};

// Rich progressions (4 bars each) in semitones relative to tonic
const MAJOR_PROGRESSIONS: ChordBar[][] = [
  // I - V - vi - IV (Classic emotional indie pop)
  [
    { intervals: [0, 4, 7, 11], bassOffset: 0 },
    { intervals: [7, 11, 14, 17], bassOffset: 7 },
    { intervals: [9, 12, 16, 19], bassOffset: 9 },
    { intervals: [5, 9, 12, 16], bassOffset: 5 },
  ],
  // IVmaj7 - V7 - iii7 - vi7 (City-pop / nostalgic Vietnamese ballad)
  [
    { intervals: [5, 9, 12, 16], bassOffset: 5 },
    { intervals: [7, 11, 14, 17], bassOffset: 7 },
    { intervals: [4, 7, 11, 14], bassOffset: 4 },
    { intervals: [9, 12, 16, 19], bassOffset: 9 },
  ],
  // Imaj7 - iii7 - IVmaj7 - iv6 (Romantic bittersweet)
  [
    { intervals: [0, 4, 7, 11], bassOffset: 0 },
    { intervals: [4, 7, 11, 14], bassOffset: 4 },
    { intervals: [5, 9, 12, 16], bassOffset: 5 },
    { intervals: [5, 8, 12, 14], bassOffset: 5 },
  ],
  // ii9 - V13 - Imaj7 - vi7 (Warm jazzy lo-fi / cafe)
  [
    { intervals: [2, 5, 9, 12, 16], bassOffset: 2 },
    { intervals: [7, 11, 14, 17, 21], bassOffset: 7 },
    { intervals: [0, 4, 7, 11, 14], bassOffset: 0 },
    { intervals: [9, 12, 16, 19], bassOffset: 9 },
  ],
  // I - IV - vi - V (Uplifting student acoustic)
  [
    { intervals: [0, 4, 7, 12], bassOffset: 0 },
    { intervals: [5, 9, 12, 17], bassOffset: 5 },
    { intervals: [9, 12, 16, 19], bassOffset: 9 },
    { intervals: [7, 11, 14, 19], bassOffset: 7 },
  ],
  // IVmaj7 - I/3 - ii7 - V7sus4 (Dream pop floating)
  [
    { intervals: [5, 9, 12, 16], bassOffset: 5 },
    { intervals: [0, 4, 7, 11], bassOffset: 4 },
    { intervals: [2, 5, 9, 12], bassOffset: 2 },
    { intervals: [7, 12, 14, 17], bassOffset: 7 },
  ],
];

const MINOR_PROGRESSIONS: ChordBar[][] = [
  // i7 - bVII - bVImaj7 - V7 (Deep nostalgic)
  [
    { intervals: [0, 3, 7, 10], bassOffset: 0 },
    { intervals: [10, 14, 17, 20], bassOffset: 10 },
    { intervals: [8, 12, 15, 19], bassOffset: 8 },
    { intervals: [7, 11, 14, 17], bassOffset: 7 },
  ],
  // i9 - iv7 - bVImaj7 - v7 (Lo-fi rainy night)
  [
    { intervals: [0, 3, 7, 10, 14], bassOffset: 0 },
    { intervals: [5, 8, 12, 15], bassOffset: 5 },
    { intervals: [8, 12, 15, 19], bassOffset: 8 },
    { intervals: [7, 10, 14, 17], bassOffset: 7 },
  ],
  // iv7 - bVII7 - bIIImaj7 - i7 (Underground soulful boom-bap)
  [
    { intervals: [5, 8, 12, 15], bassOffset: 5 },
    { intervals: [10, 14, 17, 20], bassOffset: 10 },
    { intervals: [3, 7, 10, 14], bassOffset: 3 },
    { intervals: [0, 3, 7, 10], bassOffset: 0 },
  ],
  // i7 - bIIImaj7 - IV7 - bVImaj7 (Dorian chill)
  [
    { intervals: [0, 3, 7, 10], bassOffset: 0 },
    { intervals: [3, 7, 10, 14], bassOffset: 3 },
    { intervals: [5, 9, 12, 15], bassOffset: 5 },
    { intervals: [8, 12, 15, 19], bassOffset: 8 },
  ],
  // i - v - bVI - bVII (Indie rock anthemic minor)
  [
    { intervals: [0, 3, 7, 12], bassOffset: 0 },
    { intervals: [7, 10, 14, 19], bassOffset: 7 },
    { intervals: [8, 12, 15, 20], bassOffset: 8 },
    { intervals: [10, 14, 17, 22], bassOffset: 10 },
  ],
];

// Distinct rhythmic templates (16th-note step offsets within a 2-bar = 32-step phrase)
const RHYTHM_MOTIFS: number[][] = [
  // 0: Lyrical ballad (long held notes + breathing space)
  [0, 6, 12, 16, 22, 26],
  // 1: Syncopated indie pop hook
  [0, 3, 6, 10, 14, 16, 19, 22, 24, 28],
  // 2: Bouncy student acoustic strummer
  [0, 4, 6, 8, 12, 16, 20, 22, 24, 28],
  // 3: Dream pop spacious float
  [0, 8, 14, 18, 24],
  // 4: Call & response motif (dense bar 1, open bar 2)
  [0, 2, 4, 6, 10, 16, 20, 26],
  // 5: Underground melodic chop
  [0, 3, 6, 8, 11, 14, 18, 22, 24, 27, 30],
  // 6: Driving indie rock riff
  [0, 2, 4, 7, 8, 12, 16, 18, 20, 23, 24, 28],
  // 7: Vietnamese folk pentatonic flow (with pickup & melisma)
  [0, 4, 7, 10, 14, 16, 20, 24, 28],
];

function selectArrangement(trackId: string, genre: string, mood: string, rand: () => number): ArrangementStyle {
  if (trackId.startsWith('pod-') || trackId.startsWith('book-')) {
    return 'ambient-underscore';
  }
  const g = genre.toLowerCase();
  if (g.includes('acoustic')) return 'acoustic-guitar';
  if (g.includes('dream')) return 'dream-pop-shimmer';
  if (g.includes('lo-fi') || g.includes('lofi')) return 'lofi-rhodes';
  if (g.includes('underground') || g.includes('rap')) return 'underground-boom';
  if (g.includes('rock')) return 'indie-rock-drive';
  if (g.includes('folk')) return 'folk-tranh-sao';
  if (g.includes('indie pop')) {
    return mood.includes('Mưa') || rand() < 0.35 ? 'lofi-rhodes' : 'indie-pop-synth';
  }
  const styles: ArrangementStyle[] = [
    'indie-pop-synth',
    'acoustic-guitar',
    'dream-pop-shimmer',
    'lofi-rhodes',
  ];
  return styles[Math.floor(rand() * styles.length)];
}

function snapToScaleMidi(rootMidi: number, scale: number[], degreeIndex: number): number {
  const len = scale.length;
  const oct = Math.floor(degreeIndex / len);
  const idx = ((degreeIndex % len) + len) % len;
  return rootMidi + oct * 12 + scale[idx];
}

function pickNearestScaleDegreeToChord(
  rootMidi: number,
  scale: number[],
  chord: ChordBar,
  targetDeg: number
): number {
  let bestDeg = targetDeg;
  let bestScore = Infinity;
  for (let d = targetDeg - 3; d <= targetDeg + 3; d++) {
    const midi = snapToScaleMidi(rootMidi, scale, d);
    const pc = (((midi - rootMidi) % 12) + 12) % 12;
    const isChordTone = chord.intervals.some((iv) => (((iv % 12) + 12) % 12) === pc);
    const dist = Math.abs(d - targetDeg);
    const score = (isChordTone ? 0 : 4) + dist;
    if (score < bestScore) {
      bestScore = score;
      bestDeg = d;
    }
  }
  return bestDeg;
}

/**
 * Composes a genuine 16-bar melody (A-A'-B-B') tailored to the track's seed,
 * chords, scale, and rhythmic template.
 */
function composeSongMelody(
  rootMidi: number,
  scale: number[],
  chords16: ChordBar[],
  style: ArrangementStyle,
  rand: () => number
): MelodyNote[] {
  const notes: MelodyNote[] = [];

  // Choose two distinct rhythmic motifs: verse (bars 0-7) and chorus (bars 8-15)
  const verseMotifIdx = Math.floor(rand() * RHYTHM_MOTIFS.length);
  let chorusMotifIdx = Math.floor(rand() * RHYTHM_MOTIFS.length);
  if (chorusMotifIdx === verseMotifIdx) {
    chorusMotifIdx = (verseMotifIdx + 2) % RHYTHM_MOTIFS.length;
  }

  const verseRhythm = RHYTHM_MOTIFS[verseMotifIdx];
  const chorusRhythm = RHYTHM_MOTIFS[chorusMotifIdx];

  // Choose melodic contour archetype for Verse A
  const contourType = Math.floor(rand() * 4); // 0: arch, 1: ascending, 2: descending, 3: wave
  const baseOctaveOffset = scale.length; // +1 octave above rootMidi

  const buildTwoBarPhrase = (
    rhythm: number[],
    startBar: number,
    centerDeg: number,
    phraseContour: number,
    prevDegrees?: number[]
  ): { phraseNotes: MelodyNote[]; degrees: number[] } => {
    const out: MelodyNote[] = [];
    const degrees: number[] = [];

    for (let k = 0; k < rhythm.length; k++) {
      const localStep = rhythm[k];
      const nextLocalStep = k + 1 < rhythm.length ? rhythm[k + 1] : 32;
      const maxLen = nextLocalStep - localStep;
      const barInSong = startBar + (localStep >= 16 ? 1 : 0);
      const chord = chords16[barInSong % chords16.length];

      let deg: number;
      if (prevDegrees && k < prevDegrees.length && k < rhythm.length - 2 && rand() < 0.72) {
        // Motif repetition with natural variation at phrase tail
        deg = prevDegrees[k] + (rand() < 0.25 ? (rand() < 0.5 ? 1 : -1) : 0);
      } else {
        const progress = k / Math.max(1, rhythm.length - 1);
        let target = centerDeg;
        if (phraseContour === 0) {
          // Arch: rises to middle then resolves
          target += Math.round(Math.sin(progress * Math.PI) * 3.5);
        } else if (phraseContour === 1) {
          // Ascending lift
          target += Math.round(progress * 4);
        } else if (phraseContour === 2) {
          // Descending sigh
          target += Math.round((1 - progress) * 4);
        } else {
          // Wave call-and-response
          target += Math.round(Math.sin(progress * Math.PI * 2) * 2.5);
        }

        if (k > 0) {
          const prev = degrees[k - 1];
          const stepBias = target > prev ? 1 : target < prev ? -1 : 0;
          const jump = rand() < 0.22 ? (rand() < 0.5 ? 2 : -2) : stepBias;
          deg = prev + jump;
        } else {
          deg = target;
        }

        // Anchor strong beats and phrase ends to chord tones
        if (localStep % 8 === 0 || k === rhythm.length - 1) {
          deg = pickNearestScaleDegreeToChord(rootMidi, scale, chord, deg);
        }
      }

      // Clamp to comfortable singing/lead register (1 to 2.5 octaves above rootMidi)
      const minDeg = baseOctaveOffset;
      const maxDeg = baseOctaveOffset + scale.length * 2;
      deg = Math.max(minDeg, Math.min(maxDeg, deg));
      degrees.push(deg);

      const midi = snapToScaleMidi(rootMidi, scale, deg);
      const noteLen =
        style === 'dream-pop-shimmer' || style === 'ambient-underscore'
          ? Math.max(2, maxLen)
          : Math.max(1, Math.min(maxLen, k === rhythm.length - 1 ? maxLen : Math.max(2, maxLen - (rand() < 0.35 ? 1 : 0))));

      // Expressive pitch slide / grace note on selected acoustic/folk/pop notes
      let slideFromMidi: number | undefined;
      if (
        k > 0 &&
        (style === 'folk-tranh-sao' || style === 'acoustic-guitar' || style === 'indie-pop-synth') &&
        rand() < 0.22
      ) {
        slideFromMidi = snapToScaleMidi(rootMidi, scale, deg - 1);
      }

      out.push({
        startStep: startBar * 16 + localStep,
        lengthSteps: noteLen,
        midi,
        velocity: localStep % 8 === 0 ? 0.95 : 0.72 + rand() * 0.2,
        slideFromMidi,
      });
    }
    return { phraseNotes: out, degrees };
  };

  // Verse: A (bars 0-1), A2 (bars 2-3), A' (bars 4-5), A2' (bars 6-7)
  const a1 = buildTwoBarPhrase(verseRhythm, 0, baseOctaveOffset + 2, contourType);
  const a2 = buildTwoBarPhrase(verseRhythm, 2, baseOctaveOffset + 1, (contourType + 2) % 4, a1.degrees);
  const a3 = buildTwoBarPhrase(verseRhythm, 4, baseOctaveOffset + 2, contourType, a1.degrees);
  const a4 = buildTwoBarPhrase(verseRhythm, 6, baseOctaveOffset, 2, a2.degrees);

  // Chorus: B (bars 8-9), B2 (bars 10-11), B' (bars 12-13), B2' (bars 14-15) — lifted higher!
  const chorusLift = baseOctaveOffset + Math.max(3, Math.floor(scale.length * 0.7));
  const b1 = buildTwoBarPhrase(chorusRhythm, 8, chorusLift, 1);
  const b2 = buildTwoBarPhrase(chorusRhythm, 10, chorusLift + 1, 0, b1.degrees);
  const b3 = buildTwoBarPhrase(chorusRhythm, 12, chorusLift + 1, 0, b1.degrees);
  const b4 = buildTwoBarPhrase(chorusRhythm, 14, baseOctaveOffset + 2, 2);

  notes.push(
    ...a1.phraseNotes,
    ...a2.phraseNotes,
    ...a3.phraseNotes,
    ...a4.phraseNotes,
    ...b1.phraseNotes,
    ...b2.phraseNotes,
    ...b3.phraseNotes,
    ...b4.phraseNotes
  );

  return notes;
}

const audioCache = new Map<string, Buffer>();

export function generateTrackWav(
  trackId: string,
  bpm: number,
  genre: string,
  mood: string
): Buffer {
  const safeBpm = Math.max(60, Math.min(156, Number.isFinite(bpm) ? bpm : 88));
  const cacheKey = `v2_${trackId}_${safeBpm}_${genre}_${mood}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;

  const seed = hashString(`${trackId}|${genre}|${mood}|${safeBpm}`);
  const rand = createRng(seed);

  const style = selectArrangement(trackId, genre, mood, rand);

  // 12 chromatic keys from E3 (52) to Eb4 (63)
  const rootMidi = 52 + (seed % 12);

  const isMinorMood =
    mood.includes('Suy') ||
    mood.includes('Mưa') ||
    mood.includes('Hoài') ||
    genre.toLowerCase().includes('underground');

  // Choose scale per style & mood
  let scale: number[];
  if (style === 'folk-tranh-sao') {
    scale = isMinorMood ? SCALES.vnPentMinor : SCALES.vnPentMajor;
  } else if (style === 'dream-pop-shimmer') {
    scale = isMinorMood ? SCALES.dorian : SCALES.lydian;
  } else if (style === 'underground-boom' || style === 'lofi-rhodes') {
    scale = isMinorMood ? SCALES.dorian : SCALES.major;
  } else if (style === 'indie-rock-drive') {
    scale = isMinorMood ? SCALES.minor : SCALES.mixolydian;
  } else {
    scale = isMinorMood ? SCALES.minor : SCALES.major;
  }

  // Pick two distinct 4-bar chord progressions: Verse (bars 0-7) and Chorus (bars 8-15)
  const progPool = isMinorMood ? MINOR_PROGRESSIONS : MAJOR_PROGRESSIONS;
  const verseProgIdx = Math.floor(rand() * progPool.length);
  const chorusProgIdx = (verseProgIdx + 1 + Math.floor(rand() * (progPool.length - 1))) % progPool.length;
  const verseProg = progPool[verseProgIdx];
  const chorusProg = progPool[chorusProgIdx];

  const chords16: ChordBar[] = [];
  for (let b = 0; b < 16; b++) {
    const src = b < 8 ? verseProg : chorusProg;
    chords16.push(src[b % 4]);
  }

  // Unique multi-section melody
  const melodyNotes = composeSongMelody(rootMidi, scale, chords16, style, rand);

  // Timing calculations for exact 16-bar seamless loop
  const beatDuration = 60 / safeBpm;
  const sixteenthDuration = beatDuration / 4;
  const barDuration = beatDuration * 4;
  const totalBars = 16;
  const durationSec = barDuration * totalBars;
  const totalSamples = Math.floor(SAMPLE_RATE * durationSec);

  // Swing amount for Lo-fi / Underground
  const swingRatio =
    style === 'lofi-rhodes' || style === 'underground-boom'
      ? 0.08 + rand() * 0.08
      : 0;

  // Unique accompaniment arpeggio pattern per track
  const arpOrder = [0, 1, 2, 3, 2, 1, 3, 2];
  const arpStepDiv = style === 'acoustic-guitar' || style === 'folk-tranh-sao' ? 2 : 4; // 8th or quarter
  const drumPatternVariant = Math.floor(rand() * 4);

  // Pre-build step-lookup array for O(1) melody sample lookup (256 16th-note steps total)
  const totalSteps = totalBars * 16;
  const stepToNote: (MelodyNote | null)[] = new Array(totalSteps).fill(null);
  for (const note of melodyNotes) {
    for (let s = note.startStep; s < Math.min(totalSteps, note.startStep + note.lengthSteps); s++) {
      stepToNote[s] = note;
    }
  }

  // Subtle delay line (~3/8 beat dotted-eighth echo) for spaciousness
  const delaySamples = Math.floor(beatDuration * 0.75 * SAMPLE_RATE);
  const delayBuf = new Float32Array(delaySamples);
  let delayWriteIdx = 0;
  const delayMix =
    style === 'dream-pop-shimmer'
      ? 0.34
      : style === 'ambient-underscore'
      ? 0.28
      : style === 'folk-tranh-sao' || style === 'indie-pop-synth'
      ? 0.22
      : 0.14;

  // Vinyl / rain texture state for lofi/ambient
  let lpNoise = 0;

  const pcm = new Int16Array(totalSamples);
  const twoPi = 2 * Math.PI;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const barFloat = t / barDuration;
    const barIdx = Math.min(totalBars - 1, Math.floor(barFloat));
    const barPos = t - barIdx * barDuration;
    const isChorus = barIdx >= 8;

    const chord = chords16[barIdx];
    const beatFloat = t / beatDuration;
    const beatIdx = Math.floor(beatFloat);
    const beatPos = t - beatIdx * beatDuration;
    const beatInBar = beatIdx % 4;

    const rawStepFloat = t / sixteenthDuration;
    const stepIdx = Math.min(totalSteps - 1, Math.floor(rawStepFloat));
    const stepInBar = stepIdx % 16;
    let stepPos = t - stepIdx * sixteenthDuration;
    if (swingRatio > 0 && stepIdx % 2 === 1) {
      stepPos = Math.max(0, stepPos - swingRatio * sixteenthDuration);
    }

    // --- 1. HARMONIC ACCOMPANIMENT (distinct per style) ---
    let harmony = 0;
    if (style === 'acoustic-guitar' || style === 'folk-tranh-sao') {
      // Fingerpicked arpeggio across chord tones
      const arpIdx = Math.floor(barPos / (sixteenthDuration * arpStepDiv));
      const arpPos = barPos - arpIdx * (sixteenthDuration * arpStepDiv);
      const chordTone = chord.intervals[arpOrder[arpIdx % arpOrder.length] % chord.intervals.length];
      const f = midiToFreq(rootMidi + chordTone);
      const bodyDecay = style === 'folk-tranh-sao' ? 4.2 : 3.2;
      const env = Math.min(1, arpPos / 0.008) * Math.exp(-arpPos * bodyDecay);
      const harmEnv = Math.exp(-arpPos * (bodyDecay * 2.4));
      harmony =
        (fastSin(twoPi * f * t) * 0.65 +
          fastSin(twoPi * f * 2 * t) * 0.28 * harmEnv +
          fastSin(twoPi * f * 3 * t) * 0.14 * harmEnv) *
        env *
        0.28;

      // Subtle sustained root pad underneath in chorus
      if (isChorus) {
        const padF = midiToFreq(rootMidi + chord.intervals[0]);
        harmony += fastSin(twoPi * padF * t) * Math.min(1, barPos / 0.15) * Math.exp(-barPos * 0.6) * 0.1;
      }
    } else if (style === 'indie-rock-drive') {
      // Rhythmic 8th-note strummed electric guitar chords with soft saturation
      const eighthDur = beatDuration / 2;
      const eighthIdx = Math.floor(barPos / eighthDur);
      const eighthPos = barPos - eighthIdx * eighthDur;
      const accent = eighthIdx % 2 === 0 ? 1.0 : 0.65;
      const env = Math.min(1, eighthPos / 0.01) * Math.exp(-eighthPos * 6.5) * accent;
      let chordSig = 0;
      for (let c = 0; c < Math.min(3, chord.intervals.length); c++) {
        const f = midiToFreq(rootMidi + chord.intervals[c]);
        chordSig += fastSin(twoPi * f * t) * 0.6 + fastSin(twoPi * f * 2 * t) * 0.28 + fastSin(twoPi * f * 3 * t) * 0.12;
      }
      harmony = Math.tanh((chordSig / 3) * 1.8) * env * (isChorus ? 0.28 : 0.2);
    } else {
      // Warm Rhodes / Dream-pop chorus pad / Chopped chords
      const attack = style === 'dream-pop-shimmer' ? 0.22 : 0.018;
      const decay =
        style === 'underground-boom'
          ? 2.2
          : style === 'dream-pop-shimmer'
          ? 0.45
          : 0.95;
      const chordBeatPos =
        style === 'underground-boom'
          ? barPos % (beatDuration * 2)
          : barPos;
      const env = Math.min(1, chordBeatPos / attack) * Math.exp(-chordBeatPos * decay);

      let padSig = 0;
      const detune = style === 'dream-pop-shimmer' ? 1.0035 : style === 'lofi-rhodes' ? 1.0015 : 1;
      for (let c = 0; c < chord.intervals.length; c++) {
        const f = midiToFreq(rootMidi + chord.intervals[c]);
        const tine =
          style === 'lofi-rhodes'
            ? fastSin(twoPi * f * 7 * t) * Math.exp(-chordBeatPos * 18) * 0.14
            : 0;
        padSig +=
          fastSin(twoPi * f * t) * 0.58 +
          fastSin(twoPi * f * detune * t) * 0.24 +
          fastSin(twoPi * f * 2 * t) * 0.14 +
          tine;
      }
      harmony = (padSig / chord.intervals.length) * env * (isChorus ? 0.34 : 0.27);
    }

    // --- 2. DISTINCT TRACK MELODY VOICE ---
    let melody = 0;
    const activeNote = stepToNote[stepIdx];
    if (activeNote) {
      const noteElapsed = (stepIdx - activeNote.startStep) * sixteenthDuration + stepPos;
      const noteTotalDur = activeNote.lengthSteps * sixteenthDuration;
      let noteMidi = activeNote.midi;

      // Expressive slide-in pitch glide (45ms)
      if (activeNote.slideFromMidi !== undefined && noteElapsed < 0.055) {
        const glideFrac = noteElapsed / 0.055;
        noteMidi = activeNote.slideFromMidi + (activeNote.midi - activeNote.slideFromMidi) * glideFrac;
      }

      // Subtle vibrato on sustained notes
      const vibDepth =
        style === 'folk-tranh-sao'
          ? 0.14
          : style === 'dream-pop-shimmer' || style === 'indie-rock-drive'
          ? 0.08
          : 0.04;
      const vib = noteElapsed > 0.12 ? fastSin(twoPi * 5.3 * noteElapsed) * vibDepth : 0;
      const f = midiToFreq(noteMidi + vib);

      const relFade = Math.min(1, Math.max(0, (noteTotalDur - noteElapsed) / 0.035));

      if (style === 'acoustic-guitar' || style === 'folk-tranh-sao') {
        const pluckEnv = Math.min(1, noteElapsed / 0.008) * Math.exp(-noteElapsed * 2.8) * relFade;
        if (style === 'folk-tranh-sao') {
          // Bamboo flute / breathy melodic tone on chorus, zither on verse
          if (isChorus) {
            const fluteEnv = Math.min(1, noteElapsed / 0.045) * Math.exp(-noteElapsed * 0.7) * relFade;
            const breath = (rand() * 2 - 1) * 0.03 * fluteEnv;
            melody =
              (fastSin(twoPi * f * t) * 0.72 +
                fastSin(twoPi * f * 2 * t) * 0.18 +
                fastSin(twoPi * f * 3 * t) * 0.08) *
                fluteEnv *
                0.28 +
              breath;
          } else {
            melody =
              (fastSin(twoPi * f * t) * 0.58 +
                fastSin(twoPi * f * 2 * t) * 0.28 * Math.exp(-noteElapsed * 5) +
                fastSin(twoPi * f * 3 * t) * 0.14 * Math.exp(-noteElapsed * 8)) *
              pluckEnv *
              0.3;
          }
        } else {
          melody =
            (fastSin(twoPi * f * t) * 0.68 +
              fastSin(twoPi * f * 2 * t) * 0.24 * Math.exp(-noteElapsed * 4.5) +
              fastSin(twoPi * f * 3 * t) * 0.1 * Math.exp(-noteElapsed * 7)) *
            pluckEnv *
            0.3;
        }
      } else if (style === 'indie-rock-drive') {
        const gtrEnv = Math.min(1, noteElapsed / 0.012) * Math.exp(-noteElapsed * 1.9) * relFade;
        const raw =
          fastSin(twoPi * f * t) * 0.65 +
          fastSin(twoPi * f * 2 * t) * 0.28 +
          fastSin(twoPi * f * 3 * t) * 0.18;
        melody = Math.tanh(raw * 2.1) * gtrEnv * 0.24;
      } else if (style === 'dream-pop-shimmer') {
        const dreamEnv = Math.min(1, noteElapsed / 0.06) * Math.exp(-noteElapsed * 1.1) * relFade;
        melody =
          (fastSin(twoPi * f * t) * 0.6 +
            fastSin(twoPi * f * 1.004 * t) * 0.25 +
            fastSin(twoPi * f * 2 * t) * 0.15) *
          dreamEnv *
          0.26;
      } else if (style === 'ambient-underscore') {
        const softEnv = Math.min(1, noteElapsed / 0.04) * Math.exp(-noteElapsed * 2.4) * relFade;
        melody =
          (fastSin(twoPi * f * t) * 0.78 + fastSin(twoPi * f * 2 * t) * 0.12) *
          softEnv *
          0.16;
      } else {
        // Indie pop bell-synth / Lofi felt piano / Underground analog lead
        const env = Math.min(1, noteElapsed / 0.014) * Math.exp(-noteElapsed * 2.2) * relFade;
        const h2 = style === 'lofi-rhodes' ? 0.14 : 0.26;
        const h3 = style === 'underground-boom' ? 0.16 : 0.07;
        melody =
          (fastSin(twoPi * f * t) * 0.7 +
            fastSin(twoPi * f * 2 * t) * h2 * Math.exp(-noteElapsed * 4) +
            fastSin(twoPi * f * 3 * t) * h3) *
          env *
          0.28 *
          activeNote.velocity;
      }
    }

    // --- 3. BASSLINE (patterned per style) ---
    let bass = 0;
    const bassFreq = midiToFreq(rootMidi - 12 + chord.bassOffset);
    if (style === 'indie-rock-drive') {
      // Driving 8th-note bass
      const eighthPos = barPos % (beatDuration / 2);
      const bEnv = Math.min(1, eighthPos / 0.01) * Math.exp(-eighthPos * 4.5);
      bass =
        (fastSin(twoPi * bassFreq * t) * 0.75 + fastSin(twoPi * bassFreq * 2 * t) * 0.22) *
        bEnv *
        0.24;
    } else if (style === 'underground-boom') {
      // 808 sub bass on syncopated steps
      const isBassHit = stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || (isChorus && stepInBar === 14);
      const bassStepPos = isBassHit ? stepPos : beatPos;
      const bEnv = Math.min(1, bassStepPos / 0.015) * Math.exp(-barPos * 1.4);
      bass = fastSin(twoPi * bassFreq * t) * bEnv * 0.28;
    } else {
      const halfBarPos = barPos % (beatDuration * 2);
      const bEnv = Math.min(1, halfBarPos / 0.02) * Math.exp(-halfBarPos * 1.5);
      bass = fastSin(twoPi * bassFreq * t) * bEnv * 0.22;
    }

    // --- 4. GROOVE / PERCUSSION ---
    let drums = 0;
    if (style !== 'ambient-underscore') {
      const kickSteps =
        style === 'underground-boom'
          ? [0, 6, 10]
          : drumPatternVariant === 0
          ? [0, 8]
          : drumPatternVariant === 1
          ? [0, 6, 8]
          : drumPatternVariant === 2
          ? [0, 10]
          : [0, 4, 8, 12];

      if (kickSteps.includes(stepInBar)) {
        const kFreq = (style === 'underground-boom' ? 48 : 54) + 78 * Math.exp(-stepPos * 38);
        const kEnv = Math.exp(-stepPos * 17);
        const kGain =
          style === 'underground-boom' || style === 'indie-rock-drive'
            ? 0.28
            : style === 'acoustic-guitar' || style === 'folk-tranh-sao'
            ? 0.14
            : 0.2;
        drums += fastSin(twoPi * kFreq * stepPos) * kEnv * kGain;
      }

      // Snare / Rim / Cajon backbeat on beats 2 & 4 (steps 4 & 12)
      if (stepInBar === 4 || stepInBar === 12) {
        const sEnv = Math.exp(-stepPos * (style === 'acoustic-guitar' ? 34 : 24));
        const white = rand() * 2 - 1;
        const sGain =
          style === 'underground-boom' || style === 'indie-rock-drive'
            ? 0.16
            : style === 'lofi-rhodes'
            ? 0.09
            : 0.07;
        drums += white * sEnv * sGain;
      }

      // Crisp hi-hat / shaker on 8th or 16th steps (chorus lifts energy!)
      const hatActive =
        style === 'underground-boom'
          ? stepInBar % 2 === 0 || (isChorus && stepInBar >= 12)
          : isChorus
          ? stepInBar % 2 === 0
          : stepInBar % 4 === 2;
      if (hatActive) {
        const hEnv = Math.exp(-stepPos * 68);
        const white = rand() * 2 - 1;
        drums += white * hEnv * (style === 'underground-boom' ? 0.065 : 0.035);
      }
    } else {
      // Gentle rain / room warmth for podcast & audiobook beds
      const rawNoise = (rand() * 2 - 1) * 0.015;
      lpNoise = lpNoise * 0.88 + rawNoise * 0.12;
      drums = lpNoise;
    }

    // Gentle lofi vinyl warmth
    if (style === 'lofi-rhodes') {
      const rawNoise = (rand() * 2 - 1) * 0.012;
      lpNoise = lpNoise * 0.85 + rawNoise * 0.15;
      drums += lpNoise;
    }

    // --- 5. FEEDBACK DELAY & MASTERING ---
    const drySignal = harmony + melody + bass + drums;
    const delayed = delayBuf[delayWriteIdx];
    const wetMelodyInput = melody * 0.85 + harmony * 0.25;
    delayBuf[delayWriteIdx] = wetMelodyInput + delayed * 0.32;
    delayWriteIdx = (delayWriteIdx + 1) % delaySamples;

    const fadeIn = Math.min(1, t / 0.18);
    const fadeOut = Math.min(1, (durationSec - t) / 0.35);
    const mixed = Math.tanh((drySignal + delayed * delayMix) * 1.12) * fadeIn * fadeOut;

    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(mixed * 26500)));
  }

  // Construct 44-byte RIFF WAV header
  const dataSize = pcm.length * 2;
  const wavBuffer = Buffer.alloc(44 + dataSize);
  wavBuffer.write('RIFF', 0);
  wavBuffer.writeUInt32LE(36 + dataSize, 4);
  wavBuffer.write('WAVE', 8);
  wavBuffer.write('fmt ', 12);
  wavBuffer.writeUInt32LE(16, 16);
  wavBuffer.writeUInt16LE(1, 20);
  wavBuffer.writeUInt16LE(1, 22);
  wavBuffer.writeUInt32LE(SAMPLE_RATE, 24);
  wavBuffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wavBuffer.writeUInt16LE(2, 32);
  wavBuffer.writeUInt16LE(16, 34);
  wavBuffer.write('data', 36);
  wavBuffer.writeUInt32LE(dataSize, 40);

  Buffer.from(pcm.buffer).copy(wavBuffer, 44);

  if (audioCache.size >= 70) {
    const firstKey = audioCache.keys().next().value;
    if (firstKey) audioCache.delete(firstKey);
  }
  audioCache.set(cacheKey, wavBuffer);
  return wavBuffer;
}
