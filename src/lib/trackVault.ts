import { EQPreset, ListeningHistoryEntry, Playlist, RepeatMode, Track } from '../types/music';

const TRACKS_STORAGE_KEY = 'muse_persisted_tracks_v1';
const OWNED_TRACKS_KEY = 'muse_owned_track_ids_v1';
const DELETED_TRACKS_KEY = 'muse_deleted_tracks_v1';
const LOCAL_SESSION_BACKUP_KEY = 'muse_local_session_backup_v1';

const IDB_NAME = 'muse_vault_db';
const IDB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const STORE_MEDIA = 'media';

export interface LocalSessionBackup {
  uid: string;
  username: string;
  displayName: string;
  role: 'listener' | 'artist';
  bio: string;
  followedArtistIds: string[];
  playbackRate: number;
  eqPreset: EQPreset;
  favorites: string[];
  playlists: Playlist[];
  listeningHistory: ListeningHistoryEntry[];
  autoRadio: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  updatedAt: string;
}

const blobUrlCache = new Map<string, string>();
const pendingBlobReads = new Map<string, Promise<Blob | null>>();

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          db.createObjectStore(STORE_MEDIA);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getDeletedTrackIds(): string[] {
  return readJson<string[]>(DELETED_TRACKS_KEY, []);
}

export function markTrackDeleted(trackId: string): void {
  const prev = getDeletedTrackIds();
  if (!prev.includes(trackId)) {
    writeJson(DELETED_TRACKS_KEY, [trackId, ...prev].slice(0, 200));
  }
}

export function unmarkTrackDeleted(trackId: string): void {
  const prev = getDeletedTrackIds();
  if (prev.includes(trackId)) {
    writeJson(
      DELETED_TRACKS_KEY,
      prev.filter((id) => id !== trackId)
    );
  }
}

function compactTrackForLocalStorage(track: Track): Track {
  const copy: Track = { ...track };
  if (copy.audioUrl && copy.audioUrl.startsWith('data:') && copy.audioUrl.length > 150000) {
    copy.audioUrl = `muse-idb://${copy.id}`;
  }
  if (copy.coverUrl && copy.coverUrl.startsWith('data:') && copy.coverUrl.length > 45000) {
    copy.coverUrl = undefined;
  }
  return copy;
}

export function readVaultTracksSync(): Track[] {
  const deleted = new Set(getDeletedTrackIds());
  const list = readJson<Track[]>(TRACKS_STORAGE_KEY, []);
  return Array.isArray(list) ? list.filter((t) => t && t.id && !deleted.has(t.id)) : [];
}

function writeVaultTracksSync(tracks: Track[]): void {
  const deleted = new Set(getDeletedTrackIds());
  const clean = tracks.filter((t) => t && t.id && !deleted.has(t.id)).slice(0, 200);
  if (!writeJson(TRACKS_STORAGE_KEY, clean)) {
    writeJson(
      TRACKS_STORAGE_KEY,
      clean.map(compactTrackForLocalStorage)
    );
  }
}

export async function readAllVaultTracks(): Promise<Track[]> {
  const deleted = new Set(getDeletedTrackIds());
  const localFallback = readVaultTracksSync();
  const db = await openVaultDb();
  if (!db) return localFallback;

  const idbTracks = await new Promise<Track[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const store = tx.objectStore(STORE_TRACKS);
      const req = store.getAll();
      req.onsuccess = () => {
        const res = Array.isArray(req.result) ? (req.result as Track[]) : [];
        resolve(res);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  const merged = new Map<string, Track>();
  for (const t of localFallback) {
    if (t && t.id && !deleted.has(t.id)) merged.set(t.id, t);
  }
  for (const t of idbTracks) {
    if (t && t.id && !deleted.has(t.id)) {
      merged.set(t.id, t);
    }
  }
  return Array.from(merged.values());
}

export async function saveTrackToVault(track: Track): Promise<void> {
  unmarkTrackDeleted(track.id);
  const current = readVaultTracksSync().filter((t) => t.id !== track.id);
  writeVaultTracksSync([track, ...current]);

  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      tx.objectStore(STORE_TRACKS).put(track);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function mergeTracksIntoVault(tracks: Track[]): Promise<void> {
  if (tracks.length === 0) return;
  const deleted = new Set(getDeletedTrackIds());
  const current = readVaultTracksSync();
  const map = new Map<string, Track>();
  for (const t of current) {
    if (t && t.id && !deleted.has(t.id)) map.set(t.id, t);
  }
  for (const t of tracks) {
    if (!t || !t.id || deleted.has(t.id)) continue;
    const prev = map.get(t.id);
    if (!prev || t.storageSource === 'firestore' || !prev.audioUrl || prev.audioUrl.startsWith('muse-idb://')) {
      map.set(t.id, t);
    }
  }
  writeVaultTracksSync(Array.from(map.values()));

  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      const store = tx.objectStore(STORE_TRACKS);
      for (const t of tracks) {
        if (t && t.id && !deleted.has(t.id)) {
          store.put(t);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removeTrackFromVault(trackId: string): Promise<void> {
  markTrackDeleted(trackId);
  const current = readVaultTracksSync().filter((t) => t.id !== trackId);
  writeVaultTracksSync(current);

  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_TRACKS, STORE_MEDIA], 'readwrite');
      tx.objectStore(STORE_TRACKS).delete(trackId);
      tx.objectStore(STORE_MEDIA).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveAudioBlobToVault(keys: string[], blob: Blob): Promise<void> {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;

  for (const key of uniqueKeys) {
    if (!blobUrlCache.has(key)) {
      try {
        blobUrlCache.set(key, URL.createObjectURL(blob));
      } catch {
        // Ignore
      }
    }
  }

  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      for (const key of uniqueKeys) {
        store.put(blob, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAudioBlobFromVault(key: string): Promise<Blob | null> {
  if (!key) return null;
  const existingPending = pendingBlobReads.get(key);
  if (existingPending) return existingPending;

  const promise = (async () => {
    const db = await openVaultDb();
    if (!db) return null;
    return new Promise<Blob | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_MEDIA, 'readonly');
        const req = tx.objectStore(STORE_MEDIA).get(key);
        req.onsuccess = () => {
          const val = req.result;
          resolve(val instanceof Blob ? val : null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  })();

  pendingBlobReads.set(key, promise);
  try {
    return await promise;
  } finally {
    pendingBlobReads.delete(key);
  }
}

export async function getCachedAudioBlobUrl(keys: string[]): Promise<string | null> {
  for (const key of keys) {
    if (!key) continue;
    const cached = blobUrlCache.get(key);
    if (cached) return cached;
  }
  for (const key of keys) {
    if (!key) continue;
    const blob = await getAudioBlobFromVault(key);
    if (blob) {
      const url = URL.createObjectURL(blob);
      blobUrlCache.set(key, url);
      return url;
    }
  }
  return null;
}

// Track ownership registry per username/uid so studio keeps recognizing uploaded tracks
type OwnedMap = Record<string, string[]>;

export function recordOwnedTrack(ownerKeys: string[], trackId: string): void {
  const map = readJson<OwnedMap>(OWNED_TRACKS_KEY, {});
  for (const key of ownerKeys) {
    if (!key) continue;
    const prev = Array.isArray(map[key]) ? map[key] : [];
    if (!prev.includes(trackId)) {
      map[key] = [trackId, ...prev].slice(0, 200);
    }
  }
  writeJson(OWNED_TRACKS_KEY, map);
}

export function getOwnedTrackIds(ownerKeys: string[]): string[] {
  const map = readJson<OwnedMap>(OWNED_TRACKS_KEY, {});
  const ids = new Set<string>();
  for (const key of ownerKeys) {
    if (!key) continue;
    const list = map[key];
    if (Array.isArray(list)) {
      for (const id of list) ids.add(id);
    }
  }
  return Array.from(ids);
}

export function saveLocalSessionBackup(backup: LocalSessionBackup): void {
  writeJson(LOCAL_SESSION_BACKUP_KEY, backup);
}

export function readLocalSessionBackup(): LocalSessionBackup | null {
  return readJson<LocalSessionBackup | null>(LOCAL_SESSION_BACKUP_KEY, null);
}

export function clearLocalSessionBackup(): void {
  try {
    localStorage.removeItem(LOCAL_SESSION_BACKUP_KEY);
  } catch {
    // Ignore
  }
}
