import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  clearLocalSessionBackup,
  getAudioBlobFromVault,
  getDeletedTrackIds,
  getOwnedTrackIds,
  mergeTracksIntoVault,
  readAllVaultTracks,
  readLocalSessionBackup,
  readVaultTracksSync,
  recordOwnedTrack,
  removeTrackFromVault,
  saveAudioBlobToVault,
  saveLocalSessionBackup,
  saveTrackToVault,
} from '../lib/trackVault';
import { extractErrorMessage, safeParseResponse } from '../lib/safeJson';
import { offlineLoginAccount, offlineRegisterAccount } from '../lib/offlineAuthFallback';
import { ALL_CURATED_ITEMS, CURATED_PLAYLISTS } from '../data/catalog';
import {
  AdminInvite,
  AdminOverviewData,
  AdminUserSummary,
  ContentType,
  EQPreset,
  ListeningHistoryEntry,
  PlatformReview,
  Playlist,
  RepeatMode,
  SavedCredential,
  SourceType,
  Track,
  TrackMetrics,
  TrackReview,
  UserProfile,
} from '../types/music';

const ROOT_ADMIN_EMAIL = 'huathivien2005@gmail.com';
const SAVED_CREDS_KEY = 'muse_saved_credentials_v1';
const LOCAL_TOKEN_KEY = 'muse_local_session_token_v1';
const GUEST_FAVS_KEY = 'muse_guest_favorites_v1';
const GUEST_PLAYLISTS_KEY = 'muse_guest_playlists_v1';
const GUEST_HISTORY_KEY = 'muse_guest_history_v1';

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      resolve(res && res.length <= 685000 ? res : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function useMuseSync() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [localToken, setLocalToken] = useState<string | null>(() =>
    localStorage.getItem(LOCAL_TOKEN_KEY)
  );

  const [savedCredentials, setSavedCredentials] = useState<SavedCredential[]>(() =>
    readJsonStorage<SavedCredential[]>(SAVED_CREDS_KEY, [])
  );

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(GUEST_FAVS_KEY, [])
  );
  const [userPlaylists, setUserPlaylists] = useState<Playlist[]>(() =>
    readJsonStorage<Playlist[]>(GUEST_PLAYLISTS_KEY, [])
  );
  const [listeningHistory, setListeningHistory] = useState<ListeningHistoryEntry[]>(() =>
    readJsonStorage<ListeningHistoryEntry[]>(GUEST_HISTORY_KEY, [])
  );

  const [firestoreTracks, setFirestoreTracks] = useState<Track[]>([]);
  const [serverTracks, setServerTracks] = useState<Track[]>([]);
  const [serverTracksLoaded, setServerTracksLoaded] = useState(false);
  const [vaultTracks, setVaultTracks] = useState<Track[]>(() => readVaultTracksSync());
  const rehydratingIdsRef = useRef<Set<string>>(new Set());
  const cloudMigratingIdsRef = useRef<Set<string>>(new Set());
  const [firestoreTrackReviews, setFirestoreTrackReviews] = useState<TrackReview[]>([]);
  const [serverTrackReviews, setServerTrackReviews] = useState<TrackReview[]>([]);
  const [firestorePlatformReviews, setFirestorePlatformReviews] = useState<PlatformReview[]>([]);
  const [serverPlatformReviews, setServerPlatformReviews] = useState<PlatformReview[]>([]);
  const [trackMetrics, setTrackMetrics] = useState<Record<string, TrackMetrics>>({});
  const [adminOverview, setAdminOverview] = useState<AdminOverviewData | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);

  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [eqPreset, setEqPreset] = useState<EQPreset>('balanced');
  const [autoRadio, setAutoRadio] = useState<boolean>(true);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');

  // Startup Firestore connectivity check & IndexedDB track vault hydration
  useEffect(() => {
    testFirestoreConnection();
    readAllVaultTracks().then((loaded) => {
      if (loaded.length > 0) {
        setVaultTracks(loaded);
      }
    });
  }, []);

  // Fetch public server-stored community tracks
  const fetchServerTracks = useCallback(async () => {
    try {
      const res = await fetch('/api/tracks');
      const parsed = await safeParseResponse<{ tracks?: Track[] }>(res);
      if (!parsed.ok || !parsed.data) return;
      const data = parsed.data;
      if (Array.isArray(data.tracks)) {
        const deletedSet = new Set(getDeletedTrackIds());
        const mapped: Track[] = data.tracks
          .filter((t: Track) => t && t.id && !deletedSet.has(t.id))
          .map((t: Track) => ({
            ...t,
            isCommunityUpload: true,
            storageSource: 'server',
          }));
        setServerTracks(mapped);
        setServerTracksLoaded(true);
        if (mapped.length > 0) {
          void mergeTracksIntoVault(mapped);
        }
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    fetchServerTracks();
    const onFocus = () => {
      void fetchServerTracks();
    };
    window.addEventListener('focus', onFocus);
    const intervalId = window.setInterval(() => {
      void fetchServerTracks();
    }, 20000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [fetchServerTracks]);

  const fetchServerReviews = useCallback(async () => {
    try {
      const res = await fetch('/api/reviews');
      const parsed = await safeParseResponse<{
        trackReviews?: TrackReview[];
        platformReviews?: PlatformReview[];
      }>(res);
      if (!parsed.ok || !parsed.data) return;
      const data = parsed.data;
      if (Array.isArray(data.trackReviews)) {
        setServerTrackReviews(
          data.trackReviews.map((r: TrackReview) => ({ ...r, storageSource: 'server' }))
        );
      }
      if (Array.isArray(data.platformReviews)) {
        setServerPlatformReviews(
          data.platformReviews.map((r: PlatformReview) => ({ ...r, storageSource: 'server' }))
        );
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    fetchServerReviews();
  }, [fetchServerReviews]);

  const fetchTrackMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/metrics/tracks');
      const parsed = await safeParseResponse<{ metrics?: Record<string, TrackMetrics> }>(res);
      if (!parsed.ok || !parsed.data) return;
      const data = parsed.data;
      if (data.metrics && typeof data.metrics === 'object') {
        setTrackMetrics(data.metrics as Record<string, TrackMetrics>);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    fetchTrackMetrics();
  }, [fetchTrackMetrics]);

  // Listen to public Firestore community tracks in real-time
  useEffect(() => {
    const tracksQuery = query(collection(db, 'tracks'), where('isPublic', '==', true));
    const unsubscribe = onSnapshot(
      tracksQuery,
      (snapshot) => {
        const loaded: Track[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            artist: String(data.artist || ''),
            artistId: `artist_${data.uploaderId || d.id}`,
            author: data.author ? String(data.author) : undefined,
            composer: data.composer ? String(data.composer) : undefined,
            album: String(data.album || 'Độc lập'),
            genre: String(data.genre || 'Indie pop'),
            mood: String(data.mood || 'Lãng mạn'),
            bpm: Number(data.bpm || 90),
            duration: Number(data.duration || 210),
            lyrics: String(data.lyrics || ''),
            audioUrl: String(data.audioUrl || ''),
            sourceType: (data.sourceType || 'mp3') as SourceType,
            coverUrl: data.coverUrl ? String(data.coverUrl) : undefined,
            coverSeed: `${d.id}-${data.title || 'muse'}`,
            contentType: (data.contentType || 'music') as ContentType,
            releaseDate: data.createdAt?.toDate
              ? data.createdAt.toDate().toISOString().slice(0, 10)
              : new Date().toISOString().slice(0, 10),
            createdAt: data.createdAt?.toDate
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate
              ? data.updatedAt.toDate().toISOString()
              : undefined,
            plays: 1,
            isPublic: Boolean(data.isPublic),
            uploaderId: String(data.uploaderId || ''),
            uploaderName: String(data.uploaderName || ''),
            isCommunityUpload: true,
            storageSource: 'firestore',
          };
        });
        setFirestoreTracks(loaded);
        if (loaded.length > 0) {
          void mergeTracksIntoVault(loaded);
        }
      },
      (err) => {
        console.error('Firestore tracks listener warning:', err);
      }
    );

    return () => unsubscribe();
  }, []);

  // Listen to public Firestore trackReviews and platformReviews
  useEffect(() => {
    const trQuery = query(collection(db, 'trackReviews'), where('isPublic', '==', true));
    const unsubTrackReviews = onSnapshot(
      trQuery,
      (snapshot) => {
        const loaded: TrackReview[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            trackId: String(data.trackId || ''),
            authorId: String(data.authorId || ''),
            authorName: String(data.authorName || 'Thành viên MUSE'),
            rating: Number(data.rating || 5),
            comment: String(data.comment || ''),
            createdAt: data.createdAt?.toDate
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate
              ? data.updatedAt.toDate().toISOString()
              : undefined,
            storageSource: 'firestore',
          };
        });
        setFirestoreTrackReviews(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'trackReviews');
      }
    );

    const prQuery = query(collection(db, 'platformReviews'), where('isPublic', '==', true));
    const unsubPlatformReviews = onSnapshot(
      prQuery,
      (snapshot) => {
        const loaded: PlatformReview[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            authorId: String(data.authorId || ''),
            authorName: String(data.authorName || 'Thành viên MUSE'),
            rating: Number(data.rating || 5),
            aspect: String(data.aspect || 'Tổng thể'),
            comment: String(data.comment || ''),
            createdAt: data.createdAt?.toDate
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate
              ? data.updatedAt.toDate().toISOString()
              : undefined,
            storageSource: 'firestore',
          };
        });
        setFirestorePlatformReviews(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'platformReviews');
      }
    );

    return () => {
      unsubTrackReviews();
      unsubPlatformReviews();
    };
  }, []);

  // Apply local user session payload into React state + durable local backup
  const applyLocalUserSession = useCallback(
    (u: Record<string, unknown>, tokenForBackup?: string) => {
      const resolvedFavorites = Array.isArray(u.favorites) ? (u.favorites as string[]) : [];
      const resolvedPlaylists: Playlist[] = Array.isArray(u.playlists)
        ? (u.playlists as Playlist[]).map((p) => ({
            ...p,
            genreTag: p.mood || 'Cá nhân',
            coverSeed: p.id,
            isCurated: false,
            ownerId: String(u.uid || ''),
            ownerName: String(u.displayName || ''),
          }))
        : [];
      const resolvedHistory = Array.isArray(u.listeningHistory)
        ? (u.listeningHistory as ListeningHistoryEntry[])
        : [];
      const resolvedFollowed = Array.isArray(u.followedArtistIds)
        ? (u.followedArtistIds as string[])
        : [];
      const resolvedRate = Number(u.playbackRate) || 1;
      const resolvedEq = ((u.eqPreset as EQPreset) || 'balanced') as EQPreset;
      const qState = (u.queueState || {}) as {
        autoRadio?: boolean;
        shuffle?: boolean;
        repeatMode?: RepeatMode;
      };
      const resolvedAutoRadio = qState.autoRadio !== undefined ? Boolean(qState.autoRadio) : true;
      const resolvedShuffle = Boolean(qState.shuffle);
      const resolvedRepeat = qState.repeatMode || 'off';

      const profile: UserProfile = {
        uid: String(u.uid || ''),
        username: String(u.username || ''),
        displayName: String(u.displayName || ''),
        role: u.role === 'artist' ? 'artist' : 'listener',
        bio: String(u.bio || ''),
        authProvider: 'local-account',
        followedArtistIds: resolvedFollowed,
        playbackRate: resolvedRate,
        eqPreset: resolvedEq,
        isAdmin: Boolean(u.isAdmin || u.isRootAdmin),
        isRootAdmin: Boolean(u.isRootAdmin),
        adminGrantedBy: u.adminGrantedBy ? String(u.adminGrantedBy) : undefined,
      };

      setUser(profile);
      setFavoriteIds(resolvedFavorites);
      setUserPlaylists(resolvedPlaylists);
      setPlaybackRate(resolvedRate);
      setEqPreset(resolvedEq);
      setAutoRadio(resolvedAutoRadio);
      setShuffle(resolvedShuffle);
      setRepeatMode(resolvedRepeat);
      setListeningHistory(resolvedHistory);

      if (tokenForBackup) {
        saveLocalSessionBackup({
          uid: profile.uid,
          username: profile.username,
          displayName: profile.displayName,
          role: profile.role,
          bio: profile.bio || '',
          followedArtistIds: resolvedFollowed,
          playbackRate: resolvedRate,
          eqPreset: resolvedEq,
          favorites: resolvedFavorites,
          playlists: resolvedPlaylists,
          listeningHistory: resolvedHistory,
          autoRadio: resolvedAutoRadio,
          shuffle: resolvedShuffle,
          repeatMode: resolvedRepeat,
          updatedAt: new Date().toISOString(),
        });
      }
    },
    []
  );

  // Restore local token session if no Firebase user is active (with automatic recovery across container restarts)
  const restoreLocalSession = useCallback(
    async (token: string) => {
      try {
        const backup = readLocalSessionBackup();
        if (token.startsWith('offline:') && backup) {
          applyLocalUserSession(
            {
              ...backup,
              queueState: {
                autoRadio: backup.autoRadio,
                shuffle: backup.shuffle,
                repeatMode: backup.repeatMode,
              },
            },
            token
          );
          return true;
        }

        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const meParsed = await safeParseResponse<{ user?: Record<string, unknown> }>(res);
        if (meParsed.ok && meParsed.data?.user) {
          applyLocalUserSession(meParsed.data.user, token);
          return true;
        }

        // If backend returned non-JSON (e.g. 404 on static preview), keep backed-up session active
        if (meParsed.isNonJsonError && backup) {
          applyLocalUserSession(
            {
              ...backup,
              queueState: {
                autoRadio: backup.autoRadio,
                shuffle: backup.shuffle,
                repeatMode: backup.repeatMode,
              },
            },
            token
          );
          return true;
        }

        // Token was invalid/expired (e.g. server container restarted & reset .data/). Try auto-recovery via saved credentials!
        const creds = readJsonStorage<SavedCredential[]>(SAVED_CREDS_KEY, []);
        const matchedCred =
          (backup ? creds.find((c) => c.username === backup.username) : null) ||
          (backup ? creds[0] : null);

        if (matchedCred) {
          const loginRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: matchedCred.username,
              password: matchedCred.password,
            }),
          });
          const loginParsed = await safeParseResponse<{
            token?: string;
            user?: Record<string, unknown>;
          }>(loginRes);
          if (loginParsed.ok && loginParsed.data?.token && loginParsed.data?.user) {
            localStorage.setItem(LOCAL_TOKEN_KEY, loginParsed.data.token);
            setLocalToken(loginParsed.data.token);
            applyLocalUserSession(loginParsed.data.user, loginParsed.data.token);
            return true;
          }

          // Server DB was wiped on restart -> re-create the remembered account & restore library seamlessly
          if (loginParsed.status === 401 && !loginParsed.isNonJsonError && backup) {
            const regRes = await fetch('/api/auth/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: matchedCred.username,
                password: matchedCred.password,
                displayName: backup.displayName || matchedCred.displayName,
                role: backup.role || 'artist',
              }),
            });
            const regParsed = await safeParseResponse<{
              token?: string;
              user?: Record<string, unknown>;
            }>(regRes);
            if (regParsed.ok && regParsed.data?.token && regParsed.data?.user) {
              const newToken = String(regParsed.data.token);
              localStorage.setItem(LOCAL_TOKEN_KEY, newToken);
              setLocalToken(newToken);
              // Push backed up profile & library back to server
              await fetch('/api/sync', {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${newToken}`,
                },
                body: JSON.stringify({
                  bio: backup.bio,
                  followedArtistIds: backup.followedArtistIds,
                  playbackRate: backup.playbackRate,
                  eqPreset: backup.eqPreset,
                  favorites: backup.favorites,
                  playlists: backup.playlists.map((p) => ({
                    id: p.id,
                    title: p.title,
                    description: p.description,
                    mood: p.mood,
                    trackIds: p.trackIds,
                    isPublic: p.isPublic,
                    updatedAt: new Date().toISOString(),
                  })),
                  listeningHistory: backup.listeningHistory,
                }),
              });
              applyLocalUserSession(
                {
                  ...regParsed.data.user,
                  bio: backup.bio,
                  followedArtistIds: backup.followedArtistIds,
                  playbackRate: backup.playbackRate,
                  eqPreset: backup.eqPreset,
                  favorites: backup.favorites,
                  playlists: backup.playlists,
                  listeningHistory: backup.listeningHistory,
                },
                newToken
              );
              return true;
            }
          }
        }

        localStorage.removeItem(LOCAL_TOKEN_KEY);
        setLocalToken(null);
        return false;
      } catch {
        const backup = readLocalSessionBackup();
        if (backup) {
          applyLocalUserSession(
            {
              ...backup,
              queueState: {
                autoRadio: backup.autoRadio,
                shuffle: backup.shuffle,
                repeatMode: backup.repeatMode,
              },
            },
            token
          );
          return true;
        }
        return false;
      }
    },
    [applyLocalUserSession]
  );

  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        setFirebaseUid(fbUser.uid);
        setAuthReady(true);
      } else {
        setFirebaseUid(null);
        if (localToken) {
          await restoreLocalSession(localToken);
        }
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [localToken, restoreLocalSession]);

  // Attach user-specific Firestore listeners only while signed in with Firebase
  useEffect(() => {
    if (!firebaseUid || !auth.currentUser) return;
    const fbUser = auth.currentUser;
    const profileRef = doc(db, 'users', fbUser.uid);
    const defaultName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Thành viên MUSE';
    const defaultUsername =
      (fbUser.email?.split('@')[0] || fbUser.uid.slice(0, 10))
        .toLowerCase()
        .replace(/[^a-z0-9_.\-]/g, '') || 'museuser';

    const syncGoogleDirectoryAndAdmin = async (
      resolvedUsername: string,
      resolvedDisplayName: string,
      resolvedRole: 'listener' | 'artist'
    ) => {
      const isRootEmail =
        Boolean(fbUser.emailVerified) &&
        (fbUser.email || '').toLowerCase() === ROOT_ADMIN_EMAIL;

      let firestoreAdminDoc = false;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        firestoreAdminDoc = adminSnap.exists();
      } catch {
        // Non-fatal
      }

      try {
        const dirRef = doc(db, 'userDirectory', fbUser.uid);
        const dirSnap = await getDoc(dirRef);
        if (!dirSnap.exists()) {
          await setDoc(dirRef, {
            uid: fbUser.uid,
            username: resolvedUsername,
            displayName: resolvedDisplayName,
            role: resolvedRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(dirRef, {
            username: resolvedUsername,
            displayName: resolvedDisplayName,
            role: resolvedRole,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal
      }

      let serverIsAdmin = false;
      let serverIsRoot = false;
      try {
        const idToken = await fbUser.getIdToken();
        const res = await fetch('/api/users/sync-directory', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer fb:${idToken}`,
          },
          body: JSON.stringify({
            username: resolvedUsername,
            displayName: resolvedDisplayName,
            role: resolvedRole,
          }),
        });
        const parsed = await safeParseResponse<{ isAdmin?: boolean; isRootAdmin?: boolean }>(res);
        if (parsed.ok && parsed.data) {
          serverIsAdmin = Boolean(parsed.data.isAdmin);
          serverIsRoot = Boolean(parsed.data.isRootAdmin);
        }
      } catch {
        // Non-fatal
      }

      const finalIsRoot = isRootEmail || serverIsRoot;
      const finalIsAdmin = finalIsRoot || firestoreAdminDoc || serverIsAdmin;
      setUser((prev) =>
        prev && prev.uid === fbUser.uid
          ? { ...prev, isAdmin: finalIsAdmin, isRootAdmin: finalIsRoot }
          : prev
      );
    };

    const unsubProfile = onSnapshot(
      profileRef,
      async (snap) => {
        if (!snap.exists()) {
          try {
            await setDoc(profileRef, {
              uid: fbUser.uid,
              username: defaultUsername,
              displayName: defaultName,
              role: 'listener',
              bio: '',
              followedArtistIds: [],
              playbackRate: 1,
              eqPreset: 'balanced',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (e) {
            handleFirestoreError(e, OperationType.CREATE, `users/${fbUser.uid}`);
          }
        } else {
          const d = snap.data();
          const resolvedUsername = String(d.username || defaultUsername);
          const resolvedDisplayName = String(d.displayName || defaultName);
          const resolvedRole: 'listener' | 'artist' =
            d.role === 'artist' ? 'artist' : 'listener';
          const isRootEmail =
            Boolean(fbUser.emailVerified) &&
            (fbUser.email || '').toLowerCase() === ROOT_ADMIN_EMAIL;

          setUser((prev) => ({
            uid: fbUser.uid,
            username: resolvedUsername,
            displayName: resolvedDisplayName,
            role: resolvedRole,
            bio: String(d.bio || ''),
            authProvider: 'firebase-google',
            followedArtistIds: Array.isArray(d.followedArtistIds) ? d.followedArtistIds : [],
            playbackRate: Number(d.playbackRate) || 1,
            eqPreset: (d.eqPreset || 'balanced') as EQPreset,
            isAdmin: prev?.uid === fbUser.uid ? Boolean(prev.isAdmin || isRootEmail) : isRootEmail,
            isRootAdmin: isRootEmail,
          }));
          if (d.playbackRate) setPlaybackRate(Number(d.playbackRate));
          if (d.eqPreset) setEqPreset(d.eqPreset as EQPreset);
          void syncGoogleDirectoryAndAdmin(resolvedUsername, resolvedDisplayName, resolvedRole);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }
    );

    const favQuery = query(
      collection(db, 'users', fbUser.uid, 'favorites'),
      where('ownerId', '==', fbUser.uid)
    );
    const unsubFavs = onSnapshot(
      favQuery,
      (snap) => {
        setFavoriteIds(snap.docs.map((docItem) => docItem.id));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `users/${fbUser.uid}/favorites`);
      }
    );

    const plQuery = query(
      collection(db, 'users', fbUser.uid, 'playlists'),
      where('ownerId', '==', fbUser.uid)
    );
    const unsubPls = onSnapshot(
      plQuery,
      (snap) => {
        const pls: Playlist[] = snap.docs.map((docItem) => {
          const d = docItem.data();
          return {
            id: docItem.id,
            title: String(d.title || ''),
            description: String(d.description || ''),
            mood: String(d.mood || 'Lãng mạn'),
            genreTag: String(d.mood || 'Cá nhân'),
            trackIds: Array.isArray(d.trackIds) ? d.trackIds : [],
            coverSeed: docItem.id,
            isCurated: false,
            ownerId: fbUser.uid,
            ownerName: defaultName,
            isPublic: Boolean(d.isPublic),
          };
        });
        setUserPlaylists(pls);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `users/${fbUser.uid}/playlists`);
      }
    );

    const histQuery = query(
      collection(db, 'users', fbUser.uid, 'history'),
      where('ownerId', '==', fbUser.uid)
    );
    const unsubHistory = onSnapshot(
      histQuery,
      (snap) => {
        const items: ListeningHistoryEntry[] = snap.docs
          .map((docItem) => {
            const d = docItem.data();
            return {
              trackId: String(d.trackId || docItem.id),
              title: d.title ? String(d.title) : undefined,
              artist: d.artist ? String(d.artist) : undefined,
              playCount: Number(d.playCount || 1),
              playedAt: d.playedAt?.toDate
                ? d.playedAt.toDate().toISOString()
                : new Date().toISOString(),
            };
          })
          .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
        setListeningHistory(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `users/${fbUser.uid}/history`);
      }
    );

    return () => {
      unsubProfile();
      unsubFavs();
      unsubPls();
      unsubHistory();
    };
  }, [firebaseUid]);

  // Save credentials helper
  const saveCredentialLocally = useCallback(
    (username: string, password: string, displayName: string, remember: boolean) => {
      if (!remember) return;
      setSavedCredentials((prev) => {
        const filtered = prev.filter((c) => c.username !== username);
        const next: SavedCredential[] = [
          {
            username,
            password,
            displayName,
            lastUsedAt: new Date().toISOString(),
          },
          ...filtered,
        ].slice(0, 5);
        localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify(next));
        return next;
      });
    },
    []
  );

  const removeSavedCredential = useCallback((username: string) => {
    setSavedCredentials((prev) => {
      const next = prev.filter((c) => c.username !== username);
      localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  // Auth Actions (with safe JSON parsing & resilient offline fallback if backend returns 404/non-JSON)
  const localLogin = useCallback(
    async (username: string, password: string, remember: boolean) => {
      const cleanUsername = username.trim().toLowerCase();
      let shouldFallbackOffline = false;

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const parsed = await safeParseResponse<{
          token?: string;
          user?: Record<string, unknown>;
          error?: string;
        }>(res);

        if (parsed.ok && parsed.data?.token && parsed.data?.user) {
          localStorage.setItem(LOCAL_TOKEN_KEY, parsed.data.token);
          setLocalToken(parsed.data.token);
          applyLocalUserSession(parsed.data.user, parsed.data.token);
          saveCredentialLocally(
            String(parsed.data.user.username || cleanUsername),
            password,
            String(parsed.data.user.displayName || cleanUsername),
            remember
          );
          return;
        }

        if (!parsed.isNonJsonError) {
          throw new Error(extractErrorMessage(parsed, 'Đăng nhập thất bại.'));
        }
        shouldFallbackOffline = true;
      } catch (err) {
        if (err instanceof TypeError) {
          shouldFallbackOffline = true;
        } else {
          throw err;
        }
      }

      if (shouldFallbackOffline) {
        const offlineSession = await offlineLoginAccount(cleanUsername, password);
        if (offlineSession) {
          const backup = readLocalSessionBackup();
          const mergedUser =
            backup && backup.username === cleanUsername
              ? {
                  ...offlineSession.user,
                  bio: backup.bio,
                  followedArtistIds: backup.followedArtistIds,
                  playbackRate: backup.playbackRate,
                  eqPreset: backup.eqPreset,
                  favorites: backup.favorites,
                  playlists: backup.playlists,
                  listeningHistory: backup.listeningHistory,
                }
              : offlineSession.user;
          localStorage.setItem(LOCAL_TOKEN_KEY, offlineSession.token);
          setLocalToken(offlineSession.token);
          applyLocalUserSession(mergedUser, offlineSession.token);
          saveCredentialLocally(
            String(offlineSession.user.username || cleanUsername),
            password,
            String(offlineSession.user.displayName || cleanUsername),
            remember
          );
          return;
        }

        // Also check saved credentials on this browser if server was unreachable
        const saved = readJsonStorage<SavedCredential[]>(SAVED_CREDS_KEY, []).find(
          (c) => c.username.toLowerCase() === cleanUsername && c.password === password
        );
        if (saved) {
          const provisioned = await offlineRegisterAccount(
            saved.username,
            saved.password,
            saved.displayName,
            'artist'
          );
          localStorage.setItem(LOCAL_TOKEN_KEY, provisioned.token);
          setLocalToken(provisioned.token);
          applyLocalUserSession(provisioned.user, provisioned.token);
          return;
        }

        throw new Error(
          'Máy chủ đăng nhập tạm thời không phản hồi (404). Bạn có thể chuyển sang tab "Đăng ký nhanh" để tạo hồ sơ trên thiết bị này hoặc chọn "Tiếp tục với Google".'
        );
      }
    },
    [applyLocalUserSession, saveCredentialLocally]
  );

  const localRegister = useCallback(
    async (
      username: string,
      password: string,
      displayName: string,
      role: 'listener' | 'artist',
      remember: boolean
    ) => {
      let shouldFallbackOffline = false;

      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, displayName, role }),
        });
        const parsed = await safeParseResponse<{
          token?: string;
          user?: Record<string, unknown>;
          error?: string;
        }>(res);

        if (parsed.ok && parsed.data?.token && parsed.data?.user) {
          localStorage.setItem(LOCAL_TOKEN_KEY, parsed.data.token);
          setLocalToken(parsed.data.token);
          applyLocalUserSession(parsed.data.user, parsed.data.token);
          saveCredentialLocally(
            String(parsed.data.user.username || username),
            password,
            String(parsed.data.user.displayName || displayName || username),
            remember
          );
          return;
        }

        if (!parsed.isNonJsonError) {
          throw new Error(extractErrorMessage(parsed, 'Đăng ký thất bại.'));
        }
        shouldFallbackOffline = true;
      } catch (err) {
        if (err instanceof TypeError) {
          shouldFallbackOffline = true;
        } else {
          throw err;
        }
      }

      if (shouldFallbackOffline) {
        const offlineSession = await offlineRegisterAccount(
          username,
          password,
          displayName,
          role
        );
        localStorage.setItem(LOCAL_TOKEN_KEY, offlineSession.token);
        setLocalToken(offlineSession.token);
        applyLocalUserSession(offlineSession.user, offlineSession.token);
        saveCredentialLocally(
          String(offlineSession.user.username || username),
          password,
          String(offlineSession.user.displayName || displayName || username),
          remember
        );
      }
    },
    [applyLocalUserSession, saveCredentialLocally]
  );

  const googleLogin = useCallback(async () => {
    localStorage.removeItem(LOCAL_TOKEN_KEY);
    clearLocalSessionBackup();
    setLocalToken(null);
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    localStorage.removeItem(LOCAL_TOKEN_KEY);
    clearLocalSessionBackup();
    setLocalToken(null);
    setUser(null);
    setFavoriteIds(readJsonStorage<string[]>(GUEST_FAVS_KEY, []));
    setUserPlaylists(readJsonStorage<Playlist[]>(GUEST_PLAYLISTS_KEY, []));
    setListeningHistory(readJsonStorage<ListeningHistoryEntry[]>(GUEST_HISTORY_KEY, []));
  }, []);

  // Keep local-account backup updated continuously across edits/playlists/history
  useEffect(() => {
    if (user?.authProvider === 'local-account' && localToken) {
      saveLocalSessionBackup({
        uid: user.uid,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        bio: user.bio || '',
        followedArtistIds: user.followedArtistIds,
        playbackRate,
        eqPreset,
        favorites: favoriteIds,
        playlists: userPlaylists,
        listeningHistory,
        autoRadio,
        shuffle,
        repeatMode,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [
    user,
    localToken,
    playbackRate,
    eqPreset,
    favoriteIds,
    userPlaylists,
    listeningHistory,
    autoRadio,
    shuffle,
    repeatMode,
  ]);

  // Helper to sync local-account state to Express backend
  const pushLocalSync = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!localToken || localToken.startsWith('offline:')) return;
      try {
        await fetch('/api/sync', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localToken}`,
          },
          body: JSON.stringify(patch),
        });
      } catch {
        // Non-fatal; localSessionBackup remains up to date
      }
    },
    [localToken]
  );

  // Profile update
  const updateProfile = useCallback(
    async (patch: Partial<Pick<UserProfile, 'displayName' | 'bio' | 'role'>>) => {
      if (!user) return;
      const next = { ...user, ...patch };
      setUser(next);
      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const ref = doc(db, 'users', user.uid);
        try {
          await updateDoc(ref, {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      } else {
        await pushLocalSync(patch);
      }
    },
    [user, pushLocalSync]
  );

  // Toggle Follow Artist
  const toggleFollowArtist = useCallback(
    async (artistId: string) => {
      if (!user) return;
      const exists = user.followedArtistIds.includes(artistId);
      const nextIds = exists
        ? user.followedArtistIds.filter((id) => id !== artistId)
        : [...user.followedArtistIds, artistId].slice(0, 100);
      setUser({ ...user, followedArtistIds: nextIds });

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const ref = doc(db, 'users', user.uid);
        try {
          await updateDoc(ref, {
            followedArtistIds: nextIds,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      } else {
        await pushLocalSync({ followedArtistIds: nextIds });
      }
    },
    [user, pushLocalSync]
  );

  // Update Audio Settings (playbackRate, eqPreset)
  const updateAudioPrefs = useCallback(
    async (nextRate: number, nextEq: EQPreset) => {
      setPlaybackRate(nextRate);
      setEqPreset(nextEq);
      if (!user) return;
      setUser((prev) => (prev ? { ...prev, playbackRate: nextRate, eqPreset: nextEq } : prev));
      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const ref = doc(db, 'users', user.uid);
        try {
          await updateDoc(ref, {
            playbackRate: nextRate,
            eqPreset: nextEq,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      } else {
        await pushLocalSync({ playbackRate: nextRate, eqPreset: nextEq });
      }
    },
    [user, pushLocalSync]
  );

  // Toggle Favorite Track
  const toggleFavorite = useCallback(
    async (track: Track) => {
      const isFav = favoriteIds.includes(track.id);
      const nextFavs = isFav
        ? favoriteIds.filter((id) => id !== track.id)
        : [track.id, ...favoriteIds];
      setFavoriteIds(nextFavs);

      if (!user) {
        localStorage.setItem(GUEST_FAVS_KEY, JSON.stringify(nextFavs));
        return;
      }

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const favRef = doc(db, 'users', user.uid, 'favorites', track.id);
        try {
          if (isFav) {
            await deleteDoc(favRef);
          } else {
            await setDoc(favRef, {
              ownerId: user.uid,
              trackId: track.id,
              title: track.title.slice(0, 160),
              artist: track.artist.slice(0, 120),
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            isFav ? OperationType.DELETE : OperationType.CREATE,
            `users/${user.uid}/favorites/${track.id}`
          );
        }
      } else {
        await pushLocalSync({ favorites: nextFavs });
      }
    },
    [favoriteIds, user, pushLocalSync]
  );

  // Create Custom Playlist
  const createPlaylist = useCallback(
    async (
      title: string,
      description: string,
      mood: string,
      initialTracks?: string | string[]
    ) => {
      const id = `pl_${Date.now()}`;
      const trackIds = Array.isArray(initialTracks)
        ? initialTracks.slice(0, 100)
        : initialTracks
        ? [initialTracks]
        : [];
      const newPl: Playlist = {
        id,
        title: title.slice(0, 120),
        description: description.slice(0, 400),
        mood: mood.slice(0, 60),
        genreTag: mood.slice(0, 60),
        trackIds,
        coverSeed: id,
        isCurated: false,
        ownerId: user?.uid || 'guest',
        ownerName: user?.displayName || 'Bạn',
        isPublic: true,
      };

      const nextList = [newPl, ...userPlaylists];
      setUserPlaylists(nextList);

      if (!user) {
        localStorage.setItem(GUEST_PLAYLISTS_KEY, JSON.stringify(nextList));
        return;
      }

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const plRef = doc(db, 'users', user.uid, 'playlists', id);
        try {
          await setDoc(plRef, {
            id,
            ownerId: user.uid,
            title: newPl.title,
            description: newPl.description,
            mood: newPl.mood,
            trackIds: newPl.trackIds,
            isPublic: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/playlists/${id}`);
        }
      } else {
        await pushLocalSync({
          playlists: nextList.map((p) => ({
            id: p.id,
            title: p.title,
            description: p.description,
            mood: p.mood,
            trackIds: p.trackIds,
            isPublic: p.isPublic,
            updatedAt: new Date().toISOString(),
          })),
        });
      }
    },
    [user, userPlaylists, pushLocalSync]
  );

  // Toggle track in custom playlist
  const toggleTrackInPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const target = userPlaylists.find((p) => p.id === playlistId);
      if (!target) return;
      const exists = target.trackIds.includes(trackId);
      const nextTrackIds = exists
        ? target.trackIds.filter((id) => id !== trackId)
        : [...target.trackIds, trackId].slice(0, 100);

      const nextList = userPlaylists.map((p) =>
        p.id === playlistId ? { ...p, trackIds: nextTrackIds } : p
      );
      setUserPlaylists(nextList);

      if (!user) {
        localStorage.setItem(GUEST_PLAYLISTS_KEY, JSON.stringify(nextList));
        return;
      }

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const plRef = doc(db, 'users', user.uid, 'playlists', playlistId);
        try {
          await updateDoc(plRef, {
            trackIds: nextTrackIds,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/playlists/${playlistId}`);
        }
      } else {
        await pushLocalSync({
          playlists: nextList.map((p) => ({
            id: p.id,
            title: p.title,
            description: p.description,
            mood: p.mood,
            trackIds: p.trackIds,
            isPublic: p.isPublic,
            updatedAt: new Date().toISOString(),
          })),
        });
      }
    },
    [userPlaylists, user, pushLocalSync]
  );

  // Upload or Edit Public Track (persists to Cloud Firestore / Server + durable local vault)
  const saveCommunityTrack = useCallback(
    async (
      payload: {
        title: string;
        artist: string;
        author?: string;
        composer?: string;
        album: string;
        genre: string;
        mood: string;
        bpm: number;
        duration: number;
        lyrics: string;
        audioUrl: string;
        sourceType: SourceType;
        coverUrl?: string;
        contentType: ContentType;
        isPublic: boolean;
      },
      editingId?: string
    ) => {
      if (!user) {
        throw new Error('Vui lòng đăng nhập để đăng tải hoặc chỉnh sửa bài hát.');
      }

      const safeBpm = Math.max(40, Math.min(240, Math.round(Number(payload.bpm) || 92)));
      const safeDuration = Math.max(1, Math.min(14400, Math.round(Number(payload.duration) || 210)));
      const safeUploaderName =
        (user.displayName || user.username || 'Nghệ sĩ MUSE').trim().slice(0, 80) || 'Nghệ sĩ MUSE';
      const safeTitle = payload.title.trim().slice(0, 160);
      const safeArtist = (payload.artist.trim() || safeUploaderName).slice(0, 120);
      const safeGenre = (payload.genre.trim() || 'Indie pop').slice(0, 60);
      const safeMood = (payload.mood.trim() || 'Lãng mạn').slice(0, 60);
      const safeAlbum = (payload.album || 'Đĩa đơn độc lập').trim().slice(0, 120);
      const safeAuthor = payload.author?.trim().slice(0, 120);
      const safeComposer = payload.composer?.trim().slice(0, 120);
      const safeCoverUrl =
        payload.coverUrl?.trim() && payload.coverUrl.trim().length <= 40000
          ? payload.coverUrl.trim()
          : undefined;
      const nowIso = new Date().toISOString();

      const persistLocally = async (savedTrack: Track) => {
        recordOwnedTrack([user.uid, user.username].filter(Boolean), savedTrack.id);
        if (savedTrack.audioUrl) {
          const existingBlob = await getAudioBlobFromVault(savedTrack.audioUrl);
          if (existingBlob) {
            await saveAudioBlobToVault([savedTrack.id, savedTrack.audioUrl], existingBlob);
          }
        }
        await saveTrackToVault(savedTrack);
        setVaultTracks((prev) => [savedTrack, ...prev.filter((t) => t.id !== savedTrack.id)]);
      };

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const id = editingId || `trk_${Date.now()}`;
        const trkRef = doc(db, 'tracks', id);
        const existingLocal = vaultTracks.find((t) => t.id === id) || serverTracks.find((t) => t.id === id);

        // If editing a track that only lived on local/server before, create it in Firestore cleanly
        const isExistingFirestore =
          Boolean(editingId) && firestoreTracks.some((ft) => ft.id === editingId);

        if (editingId && isExistingFirestore) {
          try {
            const updatePayload: Record<string, unknown> = {
              uploaderName: safeUploaderName,
              title: safeTitle,
              artist: safeArtist,
              album: safeAlbum,
              genre: safeGenre,
              mood: safeMood,
              bpm: safeBpm,
              duration: safeDuration,
              lyrics: (payload.lyrics || '').slice(0, 8000),
              audioUrl: payload.audioUrl.slice(0, 700000),
              sourceType: payload.sourceType,
              contentType: payload.contentType,
              isPublic: true,
              updatedAt: serverTimestamp(),
            };
            if (safeAuthor) updatePayload.author = safeAuthor;
            if (safeComposer) updatePayload.composer = safeComposer;
            if (safeCoverUrl) updatePayload.coverUrl = safeCoverUrl;
            await updateDoc(trkRef, updatePayload);
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `tracks/${id}`);
          }
        } else {
          try {
            const createPayload: Record<string, unknown> = {
              id,
              uploaderId: user.uid,
              uploaderName: safeUploaderName,
              title: safeTitle,
              artist: safeArtist,
              album: safeAlbum,
              genre: safeGenre,
              mood: safeMood,
              bpm: safeBpm,
              duration: safeDuration,
              lyrics: (payload.lyrics || '').slice(0, 8000),
              audioUrl: payload.audioUrl.slice(0, 700000),
              sourceType: payload.sourceType,
              contentType: payload.contentType,
              isPublic: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (safeAuthor) createPayload.author = safeAuthor;
            if (safeComposer) createPayload.composer = safeComposer;
            if (safeCoverUrl) createPayload.coverUrl = safeCoverUrl;
            await setDoc(trkRef, createPayload);
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `tracks/${id}`);
          }
        }

        const savedTrack: Track = {
          id,
          title: safeTitle,
          artist: safeArtist,
          artistId: `artist_${user.uid}`,
          author: safeAuthor,
          composer: safeComposer,
          album: safeAlbum,
          genre: safeGenre,
          mood: safeMood,
          bpm: safeBpm,
          duration: safeDuration,
          lyrics: (payload.lyrics || '').slice(0, 8000),
          audioUrl: payload.audioUrl.slice(0, 700000),
          sourceType: payload.sourceType,
          coverUrl: safeCoverUrl,
          coverSeed: `${id}-${safeTitle}`,
          contentType: payload.contentType,
          releaseDate: existingLocal?.releaseDate || nowIso.slice(0, 10),
          createdAt: existingLocal?.createdAt || nowIso,
          updatedAt: nowIso,
          plays: existingLocal?.plays || 0,
          views: existingLocal?.views || 0,
          isPublic: true,
          uploaderId: user.uid,
          uploaderName: safeUploaderName,
          isCommunityUpload: true,
          storageSource: 'firestore',
        };
        await persistLocally(savedTrack);
      } else if (localToken) {
        const isExistingServer = Boolean(editingId) && serverTracks.some((st) => st.id === editingId);
        const generatedId = editingId || `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        let serverSaved: Track | undefined;

        if (!localToken.startsWith('offline:')) {
          try {
            const endpoint =
              isExistingServer && editingId ? `/api/tracks/${editingId}` : '/api/tracks';
            const method = isExistingServer && editingId ? 'PUT' : 'POST';
            const res = await fetch(endpoint, {
              method,
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${localToken}`,
              },
              body: JSON.stringify(
                method === 'POST'
                  ? { ...payload, id: generatedId, createdAt: nowIso }
                  : payload
              ),
            });
            const parsed = await safeParseResponse<{ track?: Track; error?: string }>(res);
            if (!parsed.ok && !parsed.isNonJsonError) {
              throw new Error(extractErrorMessage(parsed, 'Không thể lưu bài hát.'));
            }
            if (parsed.ok && parsed.data?.track) {
              serverSaved = parsed.data.track;
            }
          } catch (err) {
            if (!(err instanceof TypeError)) throw err;
          }
        }

        const finalTrack: Track = serverSaved
          ? { ...serverSaved, isCommunityUpload: true, storageSource: 'server' }
          : {
              id: generatedId,
              title: safeTitle,
              artist: safeArtist,
              artistId: `artist_${user.uid}`,
              author: safeAuthor,
              composer: safeComposer,
              album: safeAlbum,
              genre: safeGenre,
              mood: safeMood,
              bpm: safeBpm,
              duration: safeDuration,
              lyrics: (payload.lyrics || '').slice(0, 8000),
              audioUrl: payload.audioUrl.slice(0, 700000),
              sourceType: payload.sourceType,
              coverUrl: safeCoverUrl,
              coverSeed: `${generatedId}-${safeTitle}`,
              contentType: payload.contentType,
              releaseDate: nowIso.slice(0, 10),
              createdAt: nowIso,
              updatedAt: nowIso,
              plays: 0,
              views: 0,
              isPublic: true,
              uploaderId: user.uid,
              uploaderName: safeUploaderName,
              isCommunityUpload: true,
              storageSource: 'server',
            };

        await persistLocally(finalTrack);
        await fetchServerTracks();
      }
    },
    [user, localToken, fetchServerTracks, vaultTracks, serverTracks, firestoreTracks]
  );

  const ownedTrackIds = useMemo(() => {
    if (!user) return new Set<string>();
    const keys = [user.uid, user.username].filter(Boolean);
    return new Set(getOwnedTrackIds(keys));
  }, [user, vaultTracks]);

  const isOwnedTrack = useCallback(
    (track: Track): boolean => {
      if (!user || !track.isCommunityUpload) return false;
      return track.uploaderId === user.uid || ownedTrackIds.has(track.id);
    },
    [user, ownedTrackIds]
  );

  const deleteCommunityTrack = useCallback(
    async (track: Track) => {
      if (!user || !isOwnedTrack(track)) return;
      await removeTrackFromVault(track.id);
      setVaultTracks((prev) => prev.filter((t) => t.id !== track.id));
      setServerTracks((prev) => prev.filter((t) => t.id !== track.id));

      if (track.storageSource === 'firestore' && auth.currentUser) {
        try {
          await deleteDoc(doc(db, 'tracks', track.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `tracks/${track.id}`);
        }
      } else if (localToken) {
        await fetch(`/api/tracks/${track.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${localToken}` },
        }).catch(() => {});
        await fetchServerTracks();
      }
    },
    [user, isOwnedTrack, localToken, fetchServerTracks]
  );

  // Sync a local/server track up to Cloud Firestore for permanent cross-device storage
  const syncTrackToCloud = useCallback(
    async (track: Track): Promise<void> => {
      if (!user || user.authProvider !== 'firebase-google' || !auth.currentUser) {
        throw new Error('Vui lòng đăng nhập Google để đồng bộ bài hát lên Cloud Firestore.');
      }

      let resolvedAudioUrl = track.audioUrl;
      if (resolvedAudioUrl.startsWith('muse-idb://') || resolvedAudioUrl.startsWith('/uploads/')) {
        const cachedBlob =
          (await getAudioBlobFromVault(track.id)) ||
          (await getAudioBlobFromVault(resolvedAudioUrl));
        if (cachedBlob) {
          const inlineUrl = await blobToDataUrl(cachedBlob);
          if (inlineUrl) {
            resolvedAudioUrl = inlineUrl;
          }
        }
        if (resolvedAudioUrl.startsWith('muse-idb://')) {
          resolvedAudioUrl = `/api/audio/${track.id}?bpm=${track.bpm}&genre=${encodeURIComponent(
            track.genre
          )}&mood=${encodeURIComponent(track.mood)}`;
        }
      }

      const safeBpm = Math.max(40, Math.min(240, Math.round(Number(track.bpm) || 92)));
      const safeDuration = Math.max(1, Math.min(14400, Math.round(Number(track.duration) || 210)));
      const safeUploaderName =
        (user.displayName || user.username || track.uploaderName || 'Nghệ sĩ MUSE')
          .trim()
          .slice(0, 80) || 'Nghệ sĩ MUSE';
      const safeTitle = (track.title || 'Tác phẩm độc lập').trim().slice(0, 160);
      const safeArtist = (track.artist || safeUploaderName).trim().slice(0, 120);

      const createPayload: Record<string, unknown> = {
        id: track.id,
        uploaderId: user.uid,
        uploaderName: safeUploaderName,
        title: safeTitle,
        artist: safeArtist,
        album: (track.album || 'Đĩa đơn độc lập').trim().slice(0, 120),
        genre: (track.genre || 'Indie pop').trim().slice(0, 60),
        mood: (track.mood || 'Lãng mạn').trim().slice(0, 60),
        bpm: safeBpm,
        duration: safeDuration,
        lyrics: (track.lyrics || '').slice(0, 8000),
        audioUrl: resolvedAudioUrl.slice(0, 700000),
        sourceType: track.sourceType || 'mp3',
        contentType: track.contentType || 'music',
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (track.author?.trim()) createPayload.author = track.author.trim().slice(0, 120);
      if (track.composer?.trim()) createPayload.composer = track.composer.trim().slice(0, 120);
      if (track.coverUrl?.trim() && track.coverUrl.trim().length <= 40000) {
        createPayload.coverUrl = track.coverUrl.trim();
      }

      try {
        await setDoc(doc(db, 'tracks', track.id), createPayload);
        const updatedTrack: Track = {
          ...track,
          uploaderId: user.uid,
          uploaderName: safeUploaderName,
          audioUrl: resolvedAudioUrl.slice(0, 700000),
          storageSource: 'firestore',
        };
        recordOwnedTrack([user.uid, user.username].filter(Boolean), track.id);
        await saveTrackToVault(updatedTrack);
        setVaultTracks((prev) => [updatedTrack, ...prev.filter((t) => t.id !== track.id)]);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tracks/${track.id}`);
      }
    },
    [user]
  );

  // Automatic server re-hydration when local-account user reopens app after a server restart
  useEffect(() => {
    if (
      !user ||
      user.authProvider !== 'local-account' ||
      !localToken ||
      localToken.startsWith('offline:') ||
      !serverTracksLoaded
    ) {
      return;
    }
    const deletedSet = new Set(getDeletedTrackIds());
    const serverIds = new Set(serverTracks.map((t) => t.id));
    const missing = vaultTracks.filter(
      (t) =>
        isOwnedTrack(t) &&
        !deletedSet.has(t.id) &&
        !serverIds.has(t.id) &&
        !rehydratingIdsRef.current.has(t.id)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    (async () => {
      let restoredAny = false;
      for (const t of missing) {
        if (cancelled) break;
        rehydratingIdsRef.current.add(t.id);
        try {
          let resolvedAudioUrl = t.audioUrl;
          if (resolvedAudioUrl.startsWith('muse-idb://') || resolvedAudioUrl.startsWith('/uploads/')) {
            const cachedBlob =
              (await getAudioBlobFromVault(t.id)) ||
              (await getAudioBlobFromVault(resolvedAudioUrl));
            if (cachedBlob) {
              let needsReupload = resolvedAudioUrl.startsWith('muse-idb://');
              if (!needsReupload && resolvedAudioUrl.startsWith('/uploads/')) {
                try {
                  const head = await fetch(resolvedAudioUrl, { method: 'HEAD' });
                  if (!head.ok || head.headers.get('X-Muse-Fallback') === '1') {
                    needsReupload = true;
                  }
                } catch {
                  needsReupload = true;
                }
              }
              if (needsReupload) {
                const form = new FormData();
                form.append('audio', cachedBlob, `${t.id}.mp3`);
                const upRes = await fetch('/api/upload-audio', { method: 'POST', body: form });
                const upParsed = await safeParseResponse<{ url?: string }>(upRes);
                if (upParsed.ok && upParsed.data?.url) {
                  resolvedAudioUrl = upParsed.data.url;
                  await saveAudioBlobToVault([t.id, resolvedAudioUrl], cachedBlob);
                }
              }
            } else if (resolvedAudioUrl.startsWith('muse-idb://')) {
              resolvedAudioUrl = `/api/audio/${t.id}?bpm=${t.bpm}&genre=${encodeURIComponent(
                t.genre
              )}&mood=${encodeURIComponent(t.mood)}`;
            }
          }

          const res = await fetch('/api/tracks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localToken}`,
            },
            body: JSON.stringify({
              id: t.id,
              createdAt: t.createdAt,
              title: t.title,
              artist: t.artist,
              author: t.author,
              composer: t.composer,
              album: t.album,
              genre: t.genre,
              mood: t.mood,
              bpm: t.bpm,
              duration: t.duration,
              lyrics: t.lyrics,
              audioUrl: resolvedAudioUrl,
              sourceType: t.sourceType,
              coverUrl: t.coverUrl,
              contentType: t.contentType,
              isPublic: true,
            }),
          });
          const parsed = await safeParseResponse<{ track?: Track }>(res);
          if (parsed.ok && parsed.data?.track) {
            const updated: Track = {
              ...parsed.data.track,
              isCommunityUpload: true,
              storageSource: 'server',
            };
            await saveTrackToVault(updated);
            setVaultTracks((prev) => [updated, ...prev.filter((item) => item.id !== updated.id)]);
            restoredAny = true;
          }
        } catch {
          // Will retry on next focus/session
        }
      }
      if (restoredAny && !cancelled) {
        await fetchServerTracks();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, localToken, serverTracksLoaded, serverTracks, vaultTracks, isOwnedTrack, fetchServerTracks]);

  // Automatic Firestore re-sync for owned tracks in vault not yet present in Cloud Firestore
  useEffect(() => {
    if (!user || user.authProvider !== 'firebase-google' || !auth.currentUser) return;
    const deletedSet = new Set(getDeletedTrackIds());
    const firestoreIds = new Set(firestoreTracks.map((t) => t.id));
    const missing = vaultTracks.filter(
      (t) =>
        isOwnedTrack(t) &&
        !deletedSet.has(t.id) &&
        !firestoreIds.has(t.id) &&
        !cloudMigratingIdsRef.current.has(t.id)
    );
    if (missing.length === 0) return;

    for (const t of missing) {
      cloudMigratingIdsRef.current.add(t.id);
      void syncTrackToCloud(t).catch(() => {});
    }
  }, [user, firestoreTracks, vaultTracks, isOwnedTrack, syncTrackToCloud]);

  const recordListeningHistory = useCallback(
    async (track: Track) => {
      const now = new Date().toISOString();
      let nextPlayCount = 1;
      let nextListSnapshot: ListeningHistoryEntry[] = [];

      setListeningHistory((prev) => {
        const existing = prev.find((h) => h.trackId === track.id);
        nextPlayCount = Math.min(100000, (existing?.playCount || 0) + 1);
        const entry: ListeningHistoryEntry = {
          trackId: track.id,
          title: track.title.slice(0, 160),
          artist: track.artist.slice(0, 120),
          playedAt: now,
          playCount: nextPlayCount,
        };
        const filtered = prev.filter((h) => h.trackId !== track.id);
        nextListSnapshot = [entry, ...filtered].slice(0, 80);
        if (!user) {
          localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(nextListSnapshot));
        }
        return nextListSnapshot;
      });

      if (!user) return;

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const histRef = doc(db, 'users', user.uid, 'history', track.id);
        try {
          await setDoc(histRef, {
            ownerId: user.uid,
            trackId: track.id,
            title: track.title.slice(0, 160),
            artist: track.artist.slice(0, 120),
            playCount: nextPlayCount,
            playedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/history/${track.id}`);
        }
      } else if (localToken) {
        await pushLocalSync({ listeningHistory: nextListSnapshot });
      }
    },
    [user, localToken, pushLocalSync]
  );

  const clearListeningHistory = useCallback(async () => {
    const currentEntries = [...listeningHistory];
    setListeningHistory([]);

    if (!user) {
      localStorage.removeItem(GUEST_HISTORY_KEY);
      return;
    }

    if (user.authProvider === 'firebase-google' && auth.currentUser) {
      try {
        await Promise.all(
          currentEntries.map((entry) =>
            deleteDoc(doc(db, 'users', user.uid, 'history', entry.trackId))
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/history`);
      }
    } else if (localToken) {
      await pushLocalSync({ listeningHistory: [] });
    }
  }, [listeningHistory, user, localToken, pushLocalSync]);

  const addTrackReview = useCallback(
    async (trackId: string, rating: number, comment: string) => {
      if (!user) {
        throw new Error('Vui lòng đăng nhập để bình luận và đánh giá bài hát.');
      }
      const cleanComment = comment.trim().slice(0, 1000);
      if (!cleanComment) {
        throw new Error('Vui lòng nhập nội dung bình luận.');
      }
      const safeRating = Math.max(1, Math.min(5, Math.round(rating)));

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const id = `trev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const ref = doc(db, 'trackReviews', id);
        try {
          await setDoc(ref, {
            id,
            trackId,
            authorId: user.uid,
            authorName: user.displayName.slice(0, 80),
            rating: safeRating,
            comment: cleanComment,
            isPublic: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `trackReviews/${id}`);
        }
      } else if (localToken) {
        if (localToken.startsWith('offline:')) {
          throw new Error('Phiên ngoại tuyến chưa thể gửi bình luận công khai lên máy chủ. Vui lòng thử lại khi kết nối máy chủ sẵn sàng.');
        }
        const res = await fetch(`/api/tracks/${encodeURIComponent(trackId)}/reviews`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localToken}`,
          },
          body: JSON.stringify({ rating: safeRating, comment: cleanComment }),
        });
        const parsed = await safeParseResponse<{ error?: string }>(res);
        if (!parsed.ok) throw new Error(extractErrorMessage(parsed, 'Không thể gửi bình luận.'));
        await fetchServerReviews();
      }
    },
    [user, localToken, fetchServerReviews]
  );

  const deleteTrackReview = useCallback(
    async (review: TrackReview) => {
      if (!user || review.authorId !== user.uid) return;
      if (review.storageSource === 'firestore' && auth.currentUser) {
        try {
          await deleteDoc(doc(db, 'trackReviews', review.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `trackReviews/${review.id}`);
        }
      } else if (localToken) {
        await fetch(
          `/api/tracks/${encodeURIComponent(review.trackId)}/reviews/${encodeURIComponent(review.id)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${localToken}` },
          }
        );
        await fetchServerReviews();
      }
    },
    [user, localToken, fetchServerReviews]
  );

  const addPlatformReview = useCallback(
    async (rating: number, aspect: string, comment: string) => {
      if (!user) {
        throw new Error('Vui lòng đăng nhập để đánh giá nền tảng MUSE.');
      }
      const cleanComment = comment.trim().slice(0, 1000);
      if (!cleanComment) {
        throw new Error('Vui lòng nhập nhận xét của bạn về nền tảng.');
      }
      const safeRating = Math.max(1, Math.min(5, Math.round(rating)));
      const safeAspect = aspect.trim().slice(0, 60) || 'Tổng thể';

      if (user.authProvider === 'firebase-google' && auth.currentUser) {
        const id = `prev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const ref = doc(db, 'platformReviews', id);
        try {
          await setDoc(ref, {
            id,
            authorId: user.uid,
            authorName: user.displayName.slice(0, 80),
            rating: safeRating,
            aspect: safeAspect,
            comment: cleanComment,
            isPublic: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `platformReviews/${id}`);
        }
      } else if (localToken) {
        if (localToken.startsWith('offline:')) {
          throw new Error('Phiên ngoại tuyến chưa thể gửi đánh giá công khai lên máy chủ. Vui lòng thử lại khi kết nối máy chủ sẵn sàng.');
        }
        const res = await fetch('/api/platform-reviews', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localToken}`,
          },
          body: JSON.stringify({
            rating: safeRating,
            aspect: safeAspect,
            comment: cleanComment,
          }),
        });
        const parsed = await safeParseResponse<{ error?: string }>(res);
        if (!parsed.ok) throw new Error(extractErrorMessage(parsed, 'Không thể gửi đánh giá.'));
        await fetchServerReviews();
      }
    },
    [user, localToken, fetchServerReviews]
  );

  const deletePlatformReview = useCallback(
    async (review: PlatformReview) => {
      if (!user || review.authorId !== user.uid) return;
      if (review.storageSource === 'firestore' && auth.currentUser) {
        try {
          await deleteDoc(doc(db, 'platformReviews', review.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `platformReviews/${review.id}`);
        }
      } else if (localToken) {
        await fetch(`/api/platform-reviews/${encodeURIComponent(review.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${localToken}` },
        });
        await fetchServerReviews();
      }
    },
    [user, localToken, fetchServerReviews]
  );

  const trackReviews = useMemo(() => {
    const map = new Map<string, TrackReview>();
    for (const r of serverTrackReviews) map.set(r.id, r);
    for (const r of firestoreTrackReviews) map.set(r.id, r);
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [serverTrackReviews, firestoreTrackReviews]);

  const platformReviews = useMemo(() => {
    const map = new Map<string, PlatformReview>();
    for (const r of serverPlatformReviews) map.set(r.id, r);
    for (const r of firestorePlatformReviews) map.set(r.id, r);
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [serverPlatformReviews, firestorePlatformReviews]);

  const allTracks = useMemo(() => {
    const deletedSet = new Set(getDeletedTrackIds());
    const communityMap = new Map<string, Track>();
    for (const t of vaultTracks) {
      if (t && t.id && !deletedSet.has(t.id)) {
        communityMap.set(t.id, { ...t, isCommunityUpload: true });
      }
    }
    for (const t of serverTracks) {
      if (t && t.id && !deletedSet.has(t.id)) {
        communityMap.set(t.id, t);
      }
    }
    for (const t of firestoreTracks) {
      if (t && t.id && !deletedSet.has(t.id)) {
        communityMap.set(t.id, t);
      }
    }
    const mergedCommunity = Array.from(communityMap.values())
      .map((t) => {
        const m = trackMetrics[t.id];
        return {
          ...t,
          plays: m ? m.realPlays : t.plays || 0,
          views: m ? m.realViews : t.views || 0,
        };
      })
      .sort((a, b) =>
        (b.createdAt || b.releaseDate || '').localeCompare(a.createdAt || a.releaseDate || '')
      );
    const mergedCurated = ALL_CURATED_ITEMS.map((t) => {
      const m = trackMetrics[t.id];
      if (!m) return t;
      return {
        ...t,
        plays: (t.plays || 0) + m.realPlays,
        views: m.realViews,
      };
    });
    return [...mergedCommunity, ...mergedCurated];
  }, [vaultTracks, serverTracks, firestoreTracks, trackMetrics]);

  const communityTracks = useMemo(
    () => allTracks.filter((t) => t.isCommunityUpload),
    [allTracks]
  );

  const allPlaylists = useMemo(
    () => [...userPlaylists, ...CURATED_PLAYLISTS],
    [userPlaylists]
  );

  const getAuthBearer = useCallback(async (): Promise<string | null> => {
    if (user?.authProvider === 'firebase-google' && auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      return `fb:${idToken}`;
    }
    if (localToken) return localToken;
    return null;
  }, [user, localToken]);

  const recordTrackHit = useCallback(
    async (trackId: string, type: 'play' | 'view') => {
      setTrackMetrics((prev) => {
        const cur = prev[trackId] || { realPlays: 0, realViews: 0 };
        return {
          ...prev,
          [trackId]: {
            realPlays: cur.realPlays + (type === 'play' ? 1 : 0),
            realViews: cur.realViews + (type === 'view' ? 1 : 0),
            updatedAt: new Date().toISOString(),
          },
        };
      });
      try {
        const bearer = await getAuthBearer();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (bearer) headers.Authorization = `Bearer ${bearer}`;
        const res = await fetch(`/api/tracks/${encodeURIComponent(trackId)}/hit`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ type }),
        });
        const parsed = await safeParseResponse<{ metric?: TrackMetrics }>(res);
        if (parsed.ok && parsed.data?.metric) {
          setTrackMetrics((prev) => ({
            ...prev,
            [trackId]: parsed.data!.metric as TrackMetrics,
          }));
        }
      } catch {
        // Non-fatal
      }
    },
    [getAuthBearer]
  );

  const fetchAdminOverview = useCallback(async () => {
    if (!user?.isAdmin) return;
    setAdminLoading(true);
    try {
      const bearer = await getAuthBearer();
      if (!bearer || bearer.startsWith('offline:')) return;
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      const parsed = await safeParseResponse<{
        users?: AdminUserSummary[];
        invites?: AdminInvite[];
        totalRealPlays?: number;
        totalRealViews?: number;
      }>(res);
      if (!parsed.ok || !parsed.data) return;
      const data = parsed.data;
      const usersList = (Array.isArray(data.users) ? data.users : []) as AdminUserSummary[];
      const invitesList = (Array.isArray(data.invites) ? data.invites : []) as AdminInvite[];
      const totalRealPlays = Number(data.totalRealPlays || 0);
      const totalRealViews = Number(data.totalRealViews || 0);

      setAdminOverview({
        stats: {
          totalRealUsers: usersList.length,
          totalListeners: usersList.filter((u) => u.role === 'listener').length,
          totalArtists: usersList.filter((u) => u.role === 'artist').length,
          totalAdmins: usersList.filter((u) => u.isAdmin).length,
          totalRealPlays,
          totalRealViews,
          totalTrackReviews: trackReviews.length,
          totalPlatformReviews: platformReviews.length,
          totalFeedback: trackReviews.length + platformReviews.length,
          totalCommunityTracks: communityTracks.length,
        },
        users: usersList,
        invites: invitesList,
      });
    } finally {
      setAdminLoading(false);
    }
  }, [user, getAuthBearer, trackReviews.length, platformReviews.length, communityTracks.length]);

  const toggleShareAdmin = useCallback(
    async (targetUser: AdminUserSummary, grant: boolean) => {
      if (!user?.isAdmin) return;
      const bearer = await getAuthBearer();
      if (!bearer) throw new Error('Không có phiên xác thực quản trị.');

      const res = await fetch('/api/admin/share', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({ targetUid: targetUser.uid, grant }),
      });
      const parsed = await safeParseResponse<{ error?: string }>(res);
      if (!parsed.ok) throw new Error(extractErrorMessage(parsed, 'Không thể cập nhật quyền quản trị.'));

      if (
        user.authProvider === 'firebase-google' &&
        targetUser.authProvider === 'firebase-google' &&
        auth.currentUser
      ) {
        try {
          const adminDocRef = doc(db, 'admins', targetUser.uid);
          if (grant) {
            await setDoc(adminDocRef, {
              uid: targetUser.uid,
              displayName: targetUser.displayName.slice(0, 80),
              grantedBy: user.uid,
              createdAt: serverTimestamp(),
            });
          } else {
            await deleteDoc(adminDocRef);
          }
        } catch {
          // Non-fatal; server sharedAdminUids remains authoritative fallback
        }
      }

      await fetchAdminOverview();
    },
    [user, getAuthBearer, fetchAdminOverview]
  );

  const createAdminInvite = useCallback(async (): Promise<AdminInvite> => {
    const bearer = await getAuthBearer();
    if (!bearer) throw new Error('Vui lòng đăng nhập bằng tài khoản quản trị.');
    const res = await fetch('/api/admin/invites', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearer}` },
    });
    const parsed = await safeParseResponse<{ invite?: AdminInvite; error?: string }>(res);
    if (!parsed.ok || !parsed.data?.invite) {
      throw new Error(extractErrorMessage(parsed, 'Không thể tạo mã chia sẻ quyền.'));
    }
    await fetchAdminOverview();
    return parsed.data.invite;
  }, [getAuthBearer, fetchAdminOverview]);

  const redeemAdminInvite = useCallback(
    async (code: string): Promise<{ grantedBy: string }> => {
      const bearer = await getAuthBearer();
      if (!bearer || bearer.startsWith('offline:')) {
        throw new Error('Vui lòng đăng nhập tài khoản trực tuyến trước khi nhận quyền quản trị.');
      }
      const res = await fetch('/api/admin/invites/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({ code }),
      });
      const parsed = await safeParseResponse<{ grantedBy?: string; error?: string }>(res);
      if (!parsed.ok) throw new Error(extractErrorMessage(parsed, 'Mã chia sẻ quyền không hợp lệ.'));

      const grantedBy = String(parsed.data?.grantedBy || 'Quản trị viên');
      setUser((prev) => (prev ? { ...prev, isAdmin: true, adminGrantedBy: grantedBy } : prev));
      return { grantedBy };
    },
    [getAuthBearer]
  );

  const adminDeleteReview = useCallback(
    async (kind: 'track' | 'platform', review: TrackReview | PlatformReview) => {
      if (!user?.isAdmin) return;
      if (review.storageSource === 'firestore' && auth.currentUser) {
        const colName = kind === 'track' ? 'trackReviews' : 'platformReviews';
        try {
          await deleteDoc(doc(db, colName, review.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `${colName}/${review.id}`);
        }
      } else {
        const bearer = await getAuthBearer();
        if (!bearer) return;
        await fetch(`/api/admin/reviews/${kind}/${encodeURIComponent(review.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${bearer}` },
        });
        await fetchServerReviews();
      }
    },
    [user, getAuthBearer, fetchServerReviews]
  );

  return {
    user,
    authReady,
    savedCredentials,
    removeSavedCredential,
    localLogin,
    localRegister,
    googleLogin,
    logout,
    updateProfile,
    toggleFollowArtist,
    favoriteIds,
    toggleFavorite,
    userPlaylists,
    allPlaylists,
    createPlaylist,
    toggleTrackInPlaylist,
    listeningHistory,
    recordListeningHistory,
    clearListeningHistory,
    trackReviews,
    addTrackReview,
    deleteTrackReview,
    platformReviews,
    addPlatformReview,
    deletePlatformReview,
    trackMetrics,
    recordTrackHit,
    adminOverview,
    adminLoading,
    fetchAdminOverview,
    toggleShareAdmin,
    createAdminInvite,
    redeemAdminInvite,
    adminDeleteReview,
    allTracks,
    communityTracks,
    saveCommunityTrack,
    deleteCommunityTrack,
    isOwnedTrack,
    syncTrackToCloud,
    playbackRate,
    eqPreset,
    updateAudioPrefs,
    autoRadio,
    setAutoRadio,
    shuffle,
    setShuffle,
    repeatMode,
    setRepeatMode,
  };
}
