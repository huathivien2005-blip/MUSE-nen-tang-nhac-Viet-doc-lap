import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'muse-db.json');
const SECRET_FILE = path.join(DATA_DIR, 'session.key');
const ROOT_ADMIN_EMAIL = 'huathivien2005@gmail.com';

function readFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
      return parsed.projectId || '';
    }
  } catch {
    // Ignore
  }
  return '';
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function getSessionSecret(): string {
  if (process.env.MUSE_SESSION_SECRET) return process.env.MUSE_SESSION_SECRET;
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf-8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, 'utf-8');
  return secret;
}

const SESSION_SECRET = getSessionSecret();

interface StoredUser {
  uid: string;
  username: string;
  displayName: string;
  role: 'listener' | 'artist';
  isAdmin?: boolean;
  isRootAdmin?: boolean;
  adminGrantedBy?: string;
  bio: string;
  passwordSalt: string;
  passwordHash: string;
  followedArtistIds: string[];
  playbackRate: number;
  eqPreset: 'balanced' | 'acoustic' | 'bass' | 'lofi';
  favorites: string[];
  playlists: Array<{
    id: string;
    title: string;
    description: string;
    mood: string;
    trackIds: string[];
    isPublic: boolean;
    updatedAt: string;
  }>;
  queueState: {
    currentTrackId?: string;
    queueIds: string[];
    autoRadio: boolean;
    repeatMode: 'off' | 'all' | 'one';
    shuffle: boolean;
  };
  listeningHistory?: Array<{
    trackId: string;
    title?: string;
    artist?: string;
    playedAt: string;
    playCount: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

interface StoredFirebaseUser {
  uid: string;
  username: string;
  displayName: string;
  role: 'listener' | 'artist';
  listenCount: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredTrackMetric {
  trackId: string;
  realPlays: number;
  realViews: number;
  updatedAt: string;
}

interface StoredAdminInvite {
  code: string;
  createdBy: string;
  createdByName: string;
  isActive: boolean;
  usedBy?: string;
  usedByName?: string;
  createdAt: string;
}

interface StoredTrackReview {
  id: string;
  trackId: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredPlatformReview {
  id: string;
  authorId: string;
  authorName: string;
  rating: number;
  aspect: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredTrack {
  id: string;
  uploaderId: string;
  uploaderName: string;
  title: string;
  artist: string;
  artistId: string;
  author?: string;
  composer?: string;
  album: string;
  genre: string;
  mood: string;
  bpm: number;
  duration: number;
  lyrics: string;
  audioUrl: string;
  sourceType: 'muse-stream' | 'mp3' | 'soundcloud' | 'youtube';
  coverUrl?: string;
  coverSeed?: string;
  contentType: 'music' | 'podcast' | 'audiobook';
  releaseDate: string;
  plays: number;
  views?: number;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoreData {
  users: Record<string, StoredUser>;
  firebaseUsers: Record<string, StoredFirebaseUser>;
  sharedAdminUids: string[];
  adminInvites: Record<string, StoredAdminInvite>;
  trackMetrics: Record<string, StoredTrackMetric>;
  tracks: Record<string, StoredTrack>;
  trackReviews: Record<string, StoredTrackReview>;
  platformReviews: Record<string, StoredPlatformReview>;
}

function readDb(): StoreData {
  if (!fs.existsSync(DB_FILE)) {
    return {
      users: {},
      firebaseUsers: {},
      sharedAdminUids: [],
      adminInvites: {},
      trackMetrics: {},
      tracks: {},
      trackReviews: {},
      platformReviews: {},
    };
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: parsed.users || {},
      firebaseUsers: parsed.firebaseUsers || {},
      sharedAdminUids: Array.isArray(parsed.sharedAdminUids) ? parsed.sharedAdminUids : [],
      adminInvites: parsed.adminInvites || {},
      trackMetrics: parsed.trackMetrics || {},
      tracks: parsed.tracks || {},
      trackReviews: parsed.trackReviews || {},
      platformReviews: parsed.platformReviews || {},
    };
  } catch {
    return {
      users: {},
      firebaseUsers: {},
      sharedAdminUids: [],
      adminInvites: {},
      trackMetrics: {},
      tracks: {},
      trackReviews: {},
      platformReviews: {},
    };
  }
}

function writeDb(data: StoreData): void {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signToken(uid: string): string {
  const payload = Buffer.from(JSON.stringify({ uid, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): string | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return typeof decoded.uid === 'string' ? decoded.uid : null;
  } catch {
    return null;
  }
}

// --- Cryptographic Firebase ID Token Verifier (Zero Admin-SDK IAM Required) ---
let firebaseCertCache: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < firebaseCertCache.expiresAt && Object.keys(firebaseCertCache.certs).length > 0) {
    return firebaseCertCache.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) throw new Error('Failed to fetch Google public certificates');
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cc);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  firebaseCertCache = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseIdentity | null> {
  if (!FIREBASE_PROJECT_ID || !idToken || idToken.split('.').length !== 3) return null;
  try {
    const [headerB64, payloadB64, sigB64] = idToken.split('.');
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (!payload.exp || payload.exp * 1000 <= Date.now()) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const ok = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!ok) return null;

    return {
      uid: payload.sub,
      email: String(payload.email || '').toLowerCase(),
      emailVerified: Boolean(payload.email_verified),
      name: String(payload.name || payload.email?.split('@')[0] || 'Thành viên MUSE'),
    };
  } catch {
    return null;
  }
}

interface ResolvedActor {
  uid: string;
  authProvider: 'firebase-google' | 'local-account';
  displayName: string;
  isAdmin: boolean;
  isRootAdmin: boolean;
}

async function resolveActor(req: express.Request, db: StoreData): Promise<ResolvedActor | null> {
  const authHeader = req.headers.authorization;
  const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!rawToken) return null;

  if (rawToken.startsWith('fb:')) {
    const fb = await verifyFirebaseIdToken(rawToken.slice(3));
    if (!fb) return null;
    const isRootAdmin = fb.email === ROOT_ADMIN_EMAIL && fb.emailVerified;
    const isAdmin = isRootAdmin || db.sharedAdminUids.includes(fb.uid);
    const fbDir = db.firebaseUsers[fb.uid];
    return {
      uid: fb.uid,
      authProvider: 'firebase-google',
      displayName: fbDir?.displayName || fb.name,
      isAdmin,
      isRootAdmin,
    };
  }

  const uid = verifyToken(rawToken);
  if (!uid) return null;
  const user = db.users[uid];
  if (!user) return null;
  return {
    uid,
    authProvider: 'local-account',
    displayName: user.displayName,
    isAdmin: Boolean(user.isAdmin || user.isRootAdmin),
    isRootAdmin: Boolean(user.isRootAdmin),
  };
}

function ensureSeededRootAdmin(): void {
  const db = readDb();
  const hasRootLocal = Object.values(db.users).some((u) => u.isRootAdmin);
  if (!hasRootLocal && !Object.values(db.users).some((u) => u.username === 'admin')) {
    const uid = 'u_root_admin';
    const salt = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();
    db.users[uid] = {
      uid,
      username: 'admin',
      displayName: 'Quản trị viên MUSE',
      role: 'artist',
      isAdmin: true,
      isRootAdmin: true,
      bio: 'Tài khoản quản trị viên gốc của nền tảng nhạc Việt độc lập MUSE.',
      passwordSalt: salt,
      passwordHash: hashPassword('admin1234', salt),
      followedArtistIds: [],
      playbackRate: 1,
      eqPreset: 'balanced',
      favorites: [],
      playlists: [],
      queueState: {
        queueIds: [],
        autoRadio: true,
        repeatMode: 'off',
        shuffle: false,
      },
      listeningHistory: [],
      createdAt: now,
      updatedAt: now,
    };
    writeDb(db);
  }
}

// --- Deterministic Musical WAV Generator (Zero-Error Audio Streaming) ---
const audioCache = new Map<string, Buffer>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function generateTrackWav(trackId: string, bpm: number, genre: string, mood: string): Buffer {
  const safeBpm = Math.max(60, Math.min(160, Number.isFinite(bpm) ? bpm : 88));
  const cacheKey = `${trackId}_${safeBpm}_${genre}_${mood}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;

  const sampleRate = 22050;
  const durationSec = 32;
  const totalSamples = sampleRate * durationSec;
  const pcm = new Int16Array(totalSamples);

  const seed = hashString(cacheKey);
  // Pick musical root & scale based on seed and mood
  const roots = [53, 55, 57, 58, 60, 62, 64]; // F3, G3, A3, Bb3, C4, D4, E4
  const rootMidi = roots[seed % roots.length];

  // Romantic indie maj7 / m9 chord progressions (semitone offsets from root)
  const progressions = [
    [
      [0, 4, 7, 11],  // Imaj7
      [9, 12, 16, 19], // vi7
      [5, 9, 12, 16],  // IVmaj7
      [7, 11, 14, 17], // V7
    ],
    [
      [0, 3, 7, 10],   // im7
      [5, 8, 12, 15],  // iv7
      [8, 12, 15, 19], // bVImaj7
      [7, 10, 14, 17], // v7
    ],
    [
      [5, 9, 12, 16],  // IVmaj7
      [7, 11, 14, 16], // V6
      [4, 7, 11, 14],  // iii7
      [9, 12, 16, 19], // vi7
    ],
  ];

  const isMinor = mood.includes('Suy') || mood.includes('Mưa') || genre.includes('Underground');
  const prog = isMinor ? progressions[1] : progressions[seed % 2 === 0 ? 0 : 2];
  const pentatonic = isMinor ? [0, 3, 5, 7, 10, 12, 15, 17] : [0, 2, 4, 7, 9, 12, 14, 16];

  const beatDuration = 60 / safeBpm;
  const barDuration = beatDuration * 4;
  const isRockOrRap = genre.includes('Rock') || genre.includes('Underground');
  const isDream = genre.includes('Dream') || genre.includes('Lo-fi');

  // Pre-seed pseudo-random noise for soft vinyl/brush percussion
  let rng = (seed % 99991) + 1;
  const nextRand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barFloat = t / barDuration;
    const barIdx = Math.floor(barFloat);
    const barPos = (barFloat - barIdx) * barDuration;
    const chord = prog[barIdx % prog.length];

    const beatFloat = t / beatDuration;
    const beatIdx = Math.floor(beatFloat);
    const beatPos = (beatFloat - beatIdx) * beatDuration;

    // 1. Warm Electric Piano / Guitar Pad Chord
    const chordEnv =
      Math.min(1, barPos / 0.04) * Math.exp(-barPos * (isDream ? 0.55 : 0.9));
    let pad = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = midiToFreq(rootMidi + chord[c]);
      const phase = 2 * Math.PI * f * t;
      pad += Math.sin(phase) * 0.65 + Math.sin(phase * 2) * 0.18 + Math.sin(phase * 0.5) * 0.12;
    }
    pad = (pad / chord.length) * chordEnv * 0.34;

    // 2. Gentle Melodic Pluck (synced to 8th notes)
    const eighthDuration = beatDuration / 2;
    const eighthFloat = t / eighthDuration;
    const eighthIdx = Math.floor(eighthFloat);
    const eighthPos = (eighthFloat - eighthIdx) * eighthDuration;

    const notePatternIdx = (seed + eighthIdx * 3 + Math.floor(eighthIdx / 4)) % pentatonic.length;
    const playPluck = ((seed + eighthIdx) % 5) !== 0; // natural breathing rests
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

    // 3. Warm Sub-Bass Root on Beat 1 and 3
    const halfBarPos = barPos % (beatDuration * 2);
    const bassFreq = midiToFreq(rootMidi - 12 + chord[0]);
    const bassEnv = Math.min(1, halfBarPos / 0.02) * Math.exp(-halfBarPos * 1.4);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.24;

    // 4. Subtle Lo-fi Kick & Brushed Snare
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

    // 5. Fade in / out at loop boundaries for seamless looping
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = Math.min(1, (durationSec - t) / 0.4);
    const mixed = Math.tanh((pad + melody + bass + drums) * 1.15) * fadeIn * fadeOut;

    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(mixed * 26000)));
  }

  // Construct 44-byte RIFF WAV header
  const dataSize = pcm.length * 2;
  const wavBuffer = Buffer.alloc(44 + dataSize);
  wavBuffer.write('RIFF', 0);
  wavBuffer.writeUInt32LE(36 + dataSize, 4);
  wavBuffer.write('WAVE', 8);
  wavBuffer.write('fmt ', 12);
  wavBuffer.writeUInt32LE(16, 16); // PCM chunk size
  wavBuffer.writeUInt16LE(1, 20);  // PCM format
  wavBuffer.writeUInt16LE(1, 22);  // Mono
  wavBuffer.writeUInt32LE(sampleRate, 24);
  wavBuffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  wavBuffer.writeUInt16LE(2, 32);  // Block align
  wavBuffer.writeUInt16LE(16, 34); // Bits per sample
  wavBuffer.write('data', 36);
  wavBuffer.writeUInt32LE(dataSize, 40);

  Buffer.from(pcm.buffer).copy(wavBuffer, 44);

  if (audioCache.size > 40) {
    const firstKey = audioCache.keys().next().value;
    if (firstKey) audioCache.delete(firstKey);
  }
  audioCache.set(cacheKey, wavBuffer);
  return wavBuffer;
}

// --- Multer Storage for Real Audio & Cover Uploads ---
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.bin';
    const safeExt = ext.replace(/[^a-z0-9.]/gi, '');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
});

async function startServer() {
  ensureSeededRootAdmin();
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded audio/cover files cleanly with range support
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      acceptRanges: true,
      maxAge: '7d',
    })
  );

  // Fallback for missing uploaded audio files (e.g. across container restarts) so playback never errors
  app.get('/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    const ext = path.extname(filename).toLowerCase();
    if (['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.webm', '.flac'].includes(ext)) {
      const wav = generateTrackWav(filename, 92, 'Indie pop', 'Lãng mạn');
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Muse-Fallback', '1');
      res.setHeader('Content-Length', String(wav.length));
      res.status(200).end(wav);
      return;
    }
    res.status(404).end();
  });

  // Stream deterministic musical WAV with full HTTP 206 Byte-Range support
  app.get('/api/audio/:trackId', (req, res) => {
    const trackId = req.params.trackId || 'muse-01';
    const bpm = Number(req.query.bpm) || 88;
    const genre = String(req.query.genre || 'Indie pop');
    const mood = String(req.query.mood || 'Lãng mạn');

    const wav = generateTrackWav(trackId, bpm, genre, mood);
    const total = wav.length;
    const range = req.headers.range;

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        if (start >= total || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
          return;
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        res.end(wav.subarray(start, end + 1));
        return;
      }
    }

    res.status(200);
    res.setHeader('Content-Length', String(total));
    res.end(wav);
  });

  // Upload Audio File Endpoint
  app.post('/api/upload-audio', upload.single('audio'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Vui lòng chọn tệp âm thanh hợp lệ (MP3, WAV, OGG, M4A).' });
      return;
    }
    res.json({ url: `/uploads/${req.file.filename}`, size: req.file.size });
  });

  // Upload Cover Image Endpoint
  app.post('/api/upload-cover', upload.single('cover'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Vui lòng chọn ảnh bìa hợp lệ.' });
      return;
    }
    res.json({ url: `/uploads/${req.file.filename}` });
  });

  // --- Simple Username & Password Auth + Cross-Device Sync API ---
  app.post('/api/auth/register', (req, res) => {
    const { username, password, displayName, role } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const cleanName = String(displayName || username || '').trim();

    if (cleanUser.length < 2 || cleanUser.length > 40 || !/^[a-z0-9_.\-]+$/i.test(cleanUser)) {
      res.status(400).json({
        error: 'Tên tài khoản từ 2–40 ký tự, chỉ gồm chữ cái, số, dấu gạch dưới hoặc dấu chấm.',
      });
      return;
    }
    if (cleanPass.length < 4) {
      res.status(400).json({ error: 'Mật khẩu cần tối thiểu 4 ký tự.' });
      return;
    }

    const db = readDb();
    const exists = Object.values(db.users).find((u) => u.username === cleanUser);
    if (exists) {
      res.status(409).json({ error: 'Tên tài khoản này đã tồn tại. Vui lòng chọn tên khác hoặc đăng nhập.' });
      return;
    }

    const uid = `u_${crypto.randomBytes(8).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();
    const newUser: StoredUser = {
      uid,
      username: cleanUser,
      displayName: cleanName || cleanUser,
      role: role === 'artist' ? 'artist' : 'listener',
      bio: '',
      passwordSalt: salt,
      passwordHash: hashPassword(cleanPass, salt),
      followedArtistIds: [],
      playbackRate: 1,
      eqPreset: 'balanced',
      favorites: [],
      playlists: [],
      queueState: {
        queueIds: [],
        autoRadio: true,
        repeatMode: 'off',
        shuffle: false,
      },
      listeningHistory: [],
      createdAt: now,
      updatedAt: now,
    };

    db.users[uid] = newUser;
    writeDb(db);

    const token = signToken(uid);
    const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = newUser;
    res.json({ token, user: safeUser });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    const db = readDb();
    const user = Object.values(db.users).find((u) => u.username === cleanUser);
    if (!user) {
      res.status(401).json({ error: 'Không tìm thấy tài khoản. Vui lòng kiểm tra lại hoặc đăng ký mới.' });
      return;
    }

    const attempted = hashPassword(cleanPass, user.passwordSalt);
    if (attempted !== user.passwordHash) {
      res.status(401).json({ error: 'Mật khẩu chưa đúng. Vui lòng thử lại.' });
      return;
    }

    const token = signToken(user.uid);
    const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = user;
    res.json({ token, user: safeUser });
  });

  app.get('/api/auth/me', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Phiên đăng nhập hết hạn.' });
      return;
    }
    const db = readDb();
    const user = db.users[uid];
    if (!user) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ người dùng.' });
      return;
    }
    const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = user;
    res.json({ user: safeUser });
  });

  app.put('/api/sync', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Cần đăng nhập để đồng bộ dữ liệu.' });
      return;
    }
    const db = readDb();
    const user = db.users[uid];
    if (!user) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }

    const body = req.body || {};
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      user.displayName = body.displayName.trim().slice(0, 80);
    }
    if (typeof body.bio === 'string') {
      user.bio = body.bio.slice(0, 500);
    }
    if (body.role === 'listener' || body.role === 'artist') {
      user.role = body.role;
    }
    if (Array.isArray(body.followedArtistIds)) {
      user.followedArtistIds = body.followedArtistIds.slice(0, 100);
    }
    if (typeof body.playbackRate === 'number') {
      user.playbackRate = Math.max(0.5, Math.min(2.0, body.playbackRate));
    }
    if (['balanced', 'acoustic', 'bass', 'lofi'].includes(body.eqPreset)) {
      user.eqPreset = body.eqPreset;
    }
    if (Array.isArray(body.favorites)) {
      user.favorites = body.favorites.slice(0, 500);
    }
    if (Array.isArray(body.playlists)) {
      user.playlists = body.playlists.slice(0, 100);
    }
    if (body.queueState && typeof body.queueState === 'object') {
      user.queueState = {
        currentTrackId: body.queueState.currentTrackId,
        queueIds: Array.isArray(body.queueState.queueIds) ? body.queueState.queueIds.slice(0, 100) : [],
        autoRadio: Boolean(body.queueState.autoRadio),
        repeatMode: ['off', 'all', 'one'].includes(body.queueState.repeatMode)
          ? body.queueState.repeatMode
          : 'off',
        shuffle: Boolean(body.queueState.shuffle),
      };
    }
    if (Array.isArray(body.listeningHistory)) {
      user.listeningHistory = body.listeningHistory.slice(0, 100).map((item: Record<string, unknown>) => ({
        trackId: String(item.trackId || '').slice(0, 128),
        title: item.title ? String(item.title).slice(0, 160) : undefined,
        artist: item.artist ? String(item.artist).slice(0, 120) : undefined,
        playedAt: String(item.playedAt || new Date().toISOString()),
        playCount: Math.max(1, Math.min(100000, Math.round(Number(item.playCount) || 1))),
      }));
    }
    user.updatedAt = new Date().toISOString();
    db.users[uid] = user;
    writeDb(db);

    const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = user;
    res.json({ user: safeUser });
  });

  // --- Public Community Tracks API (for Username+Password accounts) ---
  app.get('/api/tracks', (_req, res) => {
    const db = readDb();
    const list = Object.values(db.tracks)
      .filter((t) => t.isPublic)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ tracks: list });
  });

  app.post('/api/tracks', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để đăng tải bài hát.' });
      return;
    }

    const db = readDb();
    const user = db.users[uid];
    if (!user) {
      res.status(401).json({ error: 'Tài khoản không hợp lệ.' });
      return;
    }

    const body = req.body || {};
    const requestedId =
      typeof body.id === 'string' && /^trk_[a-zA-Z0-9_-]{4,64}$/.test(body.id.trim())
        ? body.id.trim()
        : '';

    if (requestedId && db.tracks[requestedId]) {
      const existingTrack = db.tracks[requestedId];
      if (existingTrack.uploaderId === uid) {
        res.json({ track: existingTrack });
        return;
      }
    }

    const id =
      requestedId && !db.tracks[requestedId]
        ? requestedId
        : `trk_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const parsedCreatedAt =
      typeof body.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
        ? new Date(body.createdAt).toISOString()
        : now;
    const track: StoredTrack = {
      id,
      uploaderId: uid,
      uploaderName: user.displayName,
      title: String(body.title || '').trim().slice(0, 160),
      artist: String(body.artist || user.displayName).trim().slice(0, 120),
      artistId: `artist_${uid}`,
      author: body.author ? String(body.author).trim().slice(0, 120) : undefined,
      composer: body.composer ? String(body.composer).trim().slice(0, 120) : undefined,
      album: String(body.album || 'Độc lập').trim().slice(0, 120),
      genre: String(body.genre || 'Indie pop').trim().slice(0, 60),
      mood: String(body.mood || 'Lãng mạn').trim().slice(0, 60),
      bpm: Math.max(40, Math.min(240, Math.round(Number(body.bpm) || 90))),
      duration: Math.max(10, Math.min(14400, Math.round(Number(body.duration) || 210))),
      lyrics: String(body.lyrics || '').slice(0, 8000),
      audioUrl: String(body.audioUrl || `/api/audio/${id}?bpm=${Number(body.bpm) || 90}`).slice(0, 700000),
      sourceType: ['muse-stream', 'mp3', 'soundcloud', 'youtube'].includes(body.sourceType)
        ? body.sourceType
        : 'mp3',
      coverUrl: body.coverUrl ? String(body.coverUrl).slice(0, 40000) : undefined,
      coverSeed: `${id}-${body.title || 'muse'}`,
      contentType: ['music', 'podcast', 'audiobook'].includes(body.contentType)
        ? body.contentType
        : 'music',
      releaseDate: parsedCreatedAt.slice(0, 10),
      plays: 0,
      views: 0,
      isPublic: true,
      createdAt: parsedCreatedAt,
      updatedAt: now,
    };

    if (!track.title) {
      res.status(400).json({ error: 'Vui lòng nhập tên bài hát.' });
      return;
    }

    db.tracks[id] = track;
    writeDb(db);
    res.json({ track });
  });

  app.put('/api/tracks/:id', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để chỉnh sửa bài hát.' });
      return;
    }

    const db = readDb();
    const existing = db.tracks[req.params.id];
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy bài hát.' });
      return;
    }
    if (existing.uploaderId !== uid) {
      res.status(403).json({ error: 'Bạn chỉ có thể chỉnh sửa bài hát do chính mình đăng tải.' });
      return;
    }

    const body = req.body || {};
    const updated: StoredTrack = {
      ...existing,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title,
      artist: typeof body.artist === 'string' && body.artist.trim() ? body.artist.trim().slice(0, 120) : existing.artist,
      author: typeof body.author === 'string' ? body.author.trim().slice(0, 120) : existing.author,
      composer: typeof body.composer === 'string' ? body.composer.trim().slice(0, 120) : existing.composer,
      album: typeof body.album === 'string' ? body.album.trim().slice(0, 120) : existing.album,
      genre: typeof body.genre === 'string' ? body.genre.trim().slice(0, 60) : existing.genre,
      mood: typeof body.mood === 'string' ? body.mood.trim().slice(0, 60) : existing.mood,
      bpm: body.bpm ? Math.max(40, Math.min(240, Math.round(Number(body.bpm)))) : existing.bpm,
      duration: body.duration ? Math.max(10, Math.min(14400, Math.round(Number(body.duration)))) : existing.duration,
      lyrics: typeof body.lyrics === 'string' ? body.lyrics.slice(0, 8000) : existing.lyrics,
      audioUrl: typeof body.audioUrl === 'string' && body.audioUrl.trim() ? body.audioUrl.trim().slice(0, 700000) : existing.audioUrl,
      sourceType: ['muse-stream', 'mp3', 'soundcloud', 'youtube'].includes(body.sourceType)
        ? body.sourceType
        : existing.sourceType,
      coverUrl: typeof body.coverUrl === 'string' ? body.coverUrl.slice(0, 40000) : existing.coverUrl,
      contentType: ['music', 'podcast', 'audiobook'].includes(body.contentType)
        ? body.contentType
        : existing.contentType,
      isPublic: typeof body.isPublic === 'boolean' ? body.isPublic : true,
      updatedAt: new Date().toISOString(),
    };

    db.tracks[req.params.id] = updated;
    writeDb(db);
    res.json({ track: updated });
  });

  app.delete('/api/tracks/:id', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập.' });
      return;
    }

    const db = readDb();
    const existing = db.tracks[req.params.id];
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy bài hát.' });
      return;
    }
    if (existing.uploaderId !== uid) {
      res.status(403).json({ error: 'Không có quyền xóa bài hát này.' });
      return;
    }

    delete db.tracks[req.params.id];
    writeDb(db);
    res.json({ ok: true });
  });

  // --- Track Reviews & Comments + Platform Reviews API ---
  app.get('/api/reviews', (req, res) => {
    const db = readDb();
    const trackIdFilter = typeof req.query.trackId === 'string' ? req.query.trackId : null;
    const trackReviews = Object.values(db.trackReviews)
      .filter((r) => (!trackIdFilter || r.trackId === trackIdFilter))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const platformReviews = Object.values(db.platformReviews).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    res.json({ trackReviews, platformReviews });
  });

  app.post('/api/tracks/:trackId/reviews', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để bình luận và đánh giá bài hát.' });
      return;
    }
    const db = readDb();
    const user = db.users[uid];
    if (!user) {
      res.status(401).json({ error: 'Tài khoản không hợp lệ.' });
      return;
    }

    const trackId = String(req.params.trackId || '').trim().slice(0, 128);
    const body = req.body || {};
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
    const comment = String(body.comment || '').trim().slice(0, 1000);
    if (!comment) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung bình luận.' });
      return;
    }

    const id = `trev_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const review: StoredTrackReview = {
      id,
      trackId,
      authorId: uid,
      authorName: user.displayName,
      rating,
      comment,
      createdAt: now,
      updatedAt: now,
    };

    db.trackReviews[id] = review;
    writeDb(db);
    res.json({ review });
  });

  app.delete('/api/tracks/:trackId/reviews/:reviewId', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập.' });
      return;
    }
    const db = readDb();
    const existing = db.trackReviews[req.params.reviewId];
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy bình luận.' });
      return;
    }
    if (existing.authorId !== uid) {
      res.status(403).json({ error: 'Bạn chỉ có thể xóa bình luận của chính mình.' });
      return;
    }
    delete db.trackReviews[req.params.reviewId];
    writeDb(db);
    res.json({ ok: true });
  });

  app.post('/api/platform-reviews', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để đánh giá nền tảng MUSE.' });
      return;
    }
    const db = readDb();
    const user = db.users[uid];
    if (!user) {
      res.status(401).json({ error: 'Tài khoản không hợp lệ.' });
      return;
    }

    const body = req.body || {};
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
    const aspect = String(body.aspect || 'Tổng thể').trim().slice(0, 60) || 'Tổng thể';
    const comment = String(body.comment || '').trim().slice(0, 1000);
    if (!comment) {
      res.status(400).json({ error: 'Vui lòng chia sẻ cảm nhận của bạn về MUSE.' });
      return;
    }

    const id = `prev_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const review: StoredPlatformReview = {
      id,
      authorId: uid,
      authorName: user.displayName,
      rating,
      aspect,
      comment,
      createdAt: now,
      updatedAt: now,
    };

    db.platformReviews[id] = review;
    writeDb(db);
    res.json({ review });
  });

  app.delete('/api/platform-reviews/:reviewId', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const uid = verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Vui lòng đăng nhập.' });
      return;
    }
    const db = readDb();
    const existing = db.platformReviews[req.params.reviewId];
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy đánh giá.' });
      return;
    }
    if (existing.authorId !== uid) {
      res.status(403).json({ error: 'Bạn chỉ có thể xóa đánh giá của chính mình.' });
      return;
    }
    delete db.platformReviews[req.params.reviewId];
    writeDb(db);
    res.json({ ok: true });
  });

  // --- Real Per-Track Listen & View Metrics (User Edition shows per-track only; Admin sees aggregate) ---
  app.get('/api/metrics/tracks', (_req, res) => {
    const db = readDb();
    res.json({ metrics: db.trackMetrics });
  });

  app.post('/api/tracks/:trackId/hit', async (req, res) => {
    const trackId = String(req.params.trackId || '').trim().slice(0, 128);
    if (!trackId) {
      res.status(400).json({ error: 'Thiếu mã bài hát.' });
      return;
    }
    const type = req.body?.type === 'view' ? 'view' : 'play';
    const db = readDb();
    const now = new Date().toISOString();
    const existingMetric = db.trackMetrics[trackId] || {
      trackId,
      realPlays: 0,
      realViews: 0,
      updatedAt: now,
    };
    if (type === 'play') {
      existingMetric.realPlays += 1;
      if (db.tracks[trackId]) {
        db.tracks[trackId].plays = existingMetric.realPlays;
      }
      const actor = await resolveActor(req, db);
      if (actor && actor.authProvider === 'firebase-google' && db.firebaseUsers[actor.uid]) {
        db.firebaseUsers[actor.uid].listenCount += 1;
        db.firebaseUsers[actor.uid].updatedAt = now;
      }
    } else {
      existingMetric.realViews += 1;
      if (db.tracks[trackId]) {
        db.tracks[trackId].views = existingMetric.realViews;
      }
    }
    existingMetric.updatedAt = now;
    db.trackMetrics[trackId] = existingMetric;
    writeDb(db);
    res.json({ metric: existingMetric });
  });

  // --- Non-PII Firebase User Directory Sync (for real user counting & shared admin check) ---
  app.post('/api/users/sync-directory', async (req, res) => {
    const authHeader = req.headers.authorization;
    const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!rawToken.startsWith('fb:')) {
      res.status(401).json({ error: 'Yêu cầu xác thực Firebase.' });
      return;
    }
    const fb = await verifyFirebaseIdToken(rawToken.slice(3));
    if (!fb) {
      res.status(401).json({ error: 'Phiên xác thực Firebase không hợp lệ.' });
      return;
    }
    const db = readDb();
    const now = new Date().toISOString();
    const body = req.body || {};
    const existing = db.firebaseUsers[fb.uid];
    db.firebaseUsers[fb.uid] = {
      uid: fb.uid,
      username: String(body.username || existing?.username || fb.uid.slice(0, 10)).slice(0, 64),
      displayName: String(body.displayName || existing?.displayName || fb.name).slice(0, 80),
      role: body.role === 'artist' ? 'artist' : existing?.role || 'listener',
      listenCount: existing?.listenCount || 0,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    writeDb(db);

    const isRootAdmin = fb.email === ROOT_ADMIN_EMAIL && fb.emailVerified;
    const isAdmin = isRootAdmin || db.sharedAdminUids.includes(fb.uid);
    res.json({ isAdmin, isRootAdmin });
  });

  // --- Platform Admin Management & Permission Sharing API ---
  app.get('/api/admin/overview', async (req, res) => {
    const db = readDb();
    const actor = await resolveActor(req, db);
    if (!actor || !actor.isAdmin) {
      res.status(403).json({ error: 'Chỉ quản trị viên nền tảng mới có quyền truy cập.' });
      return;
    }

    const localUsers = Object.values(db.users).map((u) => ({
      uid: u.uid,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      authProvider: 'local-account' as const,
      isAdmin: Boolean(u.isAdmin || u.isRootAdmin),
      isRootAdmin: Boolean(u.isRootAdmin),
      adminGrantedBy: u.adminGrantedBy,
      createdAt: u.createdAt,
      listenCount: (u.listeningHistory || []).reduce((acc, h) => acc + (h.playCount || 1), 0),
    }));

    const googleUsers = Object.values(db.firebaseUsers).map((u) => {
      const isShared = db.sharedAdminUids.includes(u.uid);
      const isRoot =
        actor.uid === u.uid && actor.isRootAdmin;
      return {
        uid: u.uid,
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        authProvider: 'firebase-google' as const,
        isAdmin: isRoot || isShared,
        isRootAdmin: isRoot,
        createdAt: u.createdAt,
        listenCount: u.listenCount || 0,
      };
    });

    const userMap = new Map<string, (typeof localUsers)[number] | (typeof googleUsers)[number]>();
    for (const u of localUsers) userMap.set(u.uid, u);
    for (const u of googleUsers) userMap.set(u.uid, u);
    const mergedUsers = Array.from(userMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    const totalRealPlays = Object.values(db.trackMetrics).reduce(
      (sum, m) => sum + (m.realPlays || 0),
      0
    );
    const totalRealViews = Object.values(db.trackMetrics).reduce(
      (sum, m) => sum + (m.realViews || 0),
      0
    );

    const invites = Object.values(db.adminInvites).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    res.json({
      users: mergedUsers,
      invites,
      totalRealPlays,
      totalRealViews,
      serverTrackReviewsCount: Object.keys(db.trackReviews).length,
      serverPlatformReviewsCount: Object.keys(db.platformReviews).length,
      serverTracksCount: Object.keys(db.tracks).length,
    });
  });

  app.post('/api/admin/share', async (req, res) => {
    const db = readDb();
    const actor = await resolveActor(req, db);
    if (!actor || !actor.isAdmin) {
      res.status(403).json({ error: 'Chỉ quản trị viên mới có quyền chia sẻ quyền quản trị.' });
      return;
    }

    const targetUid = String(req.body?.targetUid || '').trim();
    const grant = Boolean(req.body?.grant);
    if (!targetUid) {
      res.status(400).json({ error: 'Thiếu mã tài khoản cần cập nhật quyền.' });
      return;
    }

    if (db.users[targetUid]) {
      const targetUser = db.users[targetUid];
      if (targetUser.isRootAdmin && !grant) {
        res.status(400).json({ error: 'Không thể thu hồi quyền của Quản trị viên gốc.' });
        return;
      }
      targetUser.isAdmin = grant;
      targetUser.adminGrantedBy = grant ? actor.displayName : undefined;
      targetUser.updatedAt = new Date().toISOString();
      db.users[targetUid] = targetUser;
      writeDb(db);
      res.json({ ok: true, targetUid, isAdmin: grant });
      return;
    }

    if (grant) {
      if (!db.sharedAdminUids.includes(targetUid)) {
        db.sharedAdminUids.push(targetUid);
      }
    } else {
      if (targetUid === actor.uid && actor.isRootAdmin) {
        res.status(400).json({ error: 'Không thể tự thu hồi quyền của Quản trị viên gốc.' });
        return;
      }
      db.sharedAdminUids = db.sharedAdminUids.filter((id) => id !== targetUid);
    }
    writeDb(db);
    res.json({ ok: true, targetUid, isAdmin: grant });
  });

  app.post('/api/admin/invites', async (req, res) => {
    const db = readDb();
    const actor = await resolveActor(req, db);
    if (!actor || !actor.isAdmin) {
      res.status(403).json({ error: 'Chỉ quản trị viên mới có thể tạo mã chia sẻ quyền.' });
      return;
    }
    const code = `MUSE-ADM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const invite: StoredAdminInvite = {
      code,
      createdBy: actor.uid,
      createdByName: actor.displayName,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.adminInvites[code] = invite;
    writeDb(db);
    res.json({ invite });
  });

  app.post('/api/admin/invites/redeem', async (req, res) => {
    const db = readDb();
    const actor = await resolveActor(req, db);
    if (!actor) {
      res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản trước khi nhận quyền quản trị.' });
      return;
    }
    const code = String(req.body?.code || '').trim().toUpperCase();
    const invite = db.adminInvites[code];
    if (!invite || !invite.isActive) {
      res.status(404).json({ error: 'Mã chia sẻ quyền quản trị không hợp lệ hoặc đã được sử dụng.' });
      return;
    }

    invite.isActive = false;
    invite.usedBy = actor.uid;
    invite.usedByName = actor.displayName;
    db.adminInvites[code] = invite;

    if (actor.authProvider === 'local-account' && db.users[actor.uid]) {
      db.users[actor.uid].isAdmin = true;
      db.users[actor.uid].adminGrantedBy = invite.createdByName;
      db.users[actor.uid].updatedAt = new Date().toISOString();
    } else if (actor.authProvider === 'firebase-google') {
      if (!db.sharedAdminUids.includes(actor.uid)) {
        db.sharedAdminUids.push(actor.uid);
      }
    }
    writeDb(db);
    res.json({ ok: true, isAdmin: true, grantedBy: invite.createdByName });
  });

  app.delete('/api/admin/reviews/:kind/:reviewId', async (req, res) => {
    const db = readDb();
    const actor = await resolveActor(req, db);
    if (!actor || !actor.isAdmin) {
      res.status(403).json({ error: 'Chỉ quản trị viên mới có quyền kiểm duyệt phản hồi.' });
      return;
    }
    const { kind, reviewId } = req.params;
    if (kind === 'track') {
      delete db.trackReviews[reviewId];
    } else if (kind === 'platform') {
      delete db.platformReviews[reviewId];
    }
    writeDb(db);
    res.json({ ok: true });
  });

  // --- AI Mood-Based Music Recommendation Endpoint (@google/genai) ---
  app.post('/api/ai/recommend', async (req, res) => {
    const { moodPrompt, catalogSummary } = req.body || {};
    if (!moodPrompt || typeof moodPrompt !== 'string') {
      res.status(400).json({ error: 'Vui lòng mô tả tâm trạng hoặc bối cảnh nghe nhạc của bạn.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập trong phần Secrets.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const condensedCatalog = Array.isArray(catalogSummary)
        ? catalogSummary.slice(0, 80).map((t: Record<string, unknown>) => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            genre: t.genre,
            mood: t.mood,
            bpm: t.bpm,
            contentType: t.contentType,
          }))
        : [];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Tâm trạng/bối cảnh của người nghe: "${moodPrompt}"\n\nDanh sách kho nhạc MUSE (chỉ được chọn ID có thật trong danh sách này):\n${JSON.stringify(condensedCatalog)}`,
        config: {
          systemInstruction:
            'Bạn là giám tuyển âm nhạc của MUSE — nền tảng nhạc Việt độc lập (indie, underground, nhạc sinh viên). Dựa vào tâm trạng của người dùng, hãy chọn từ 5 đến 8 ID bài hát phù hợp nhất từ danh sách cung cấp, đặt một tên playlist thật lãng mạn bằng tiếng Việt, tóm tắt ngắn gọn sắc thái tâm trạng và viết lời nhắn đồng cảm tinh tế (2-3 câu, tiếng Việt tự nhiên, không dùng từ sáo rỗng).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              curatorNote: {
                type: Type.STRING,
                description: 'Lời nhắn gợi ý tinh tế bằng tiếng Việt (2-3 câu).',
              },
              moodSummary: {
                type: Type.STRING,
                description: 'Cụm từ tóm tắt sắc thái tâm trạng (3-6 từ).',
              },
              suggestedPlaylistTitle: {
                type: Type.STRING,
                description: 'Tên playlist gợi ý bằng tiếng Việt giàu chất thơ.',
              },
              recommendedTrackIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Mảng gồm 5 đến 8 track ID chính xác từ danh sách.',
              },
            },
            required: ['curatorNote', 'moodSummary', 'suggestedPlaylistTitle', 'recommendedTrackIds'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini recommendation error:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? `Không thể kết nối AI gợi ý nhạc: ${err.message}`
            : 'Lỗi kết nối dịch vụ gợi ý AI.',
      });
    }
  });

  // Guarantee all /api/* 404s and internal errors return JSON (never HTML/plain text)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy đường dẫn API.' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      if (req.path.startsWith('/api')) {
        const msg = err instanceof Error ? err.message : 'Lỗi xử lý yêu cầu trên máy chủ.';
        res.status(500).json({ error: msg });
        return;
      }
      next(err);
    }
  );

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MUSE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
