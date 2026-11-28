import { useCallback, useEffect, useRef, useState } from 'react';
import { getClientSynthesizedAudioUrl } from '../lib/clientAudioSynth';
import { getCachedAudioBlobUrl } from '../lib/trackVault';
import { EQPreset, RepeatMode, Track } from '../types/music';

export type SleepTimerMode = 'off' | 'minutes' | 'end_of_track';

interface UseAudioEngineOptions {
  allTracks: Track[];
  playbackRate: number;
  eqPreset: EQPreset;
  repeatMode: RepeatMode;
  shuffle: boolean;
  autoRadio: boolean;
  onSleepTimerExpired?: () => void;
  onTrackPlayed?: (track: Track) => void;
  onPlaybackError?: (message: string) => void;
}

export function useAudioEngine({
  allTracks,
  playbackRate,
  eqPreset,
  repeatMode,
  shuffle,
  autoRadio,
  onSleepTimerExpired,
  onTrackPlayed,
  onPlaybackError,
}: UseAudioEngineOptions) {
  const eqAudioRef = useRef<HTMLAudioElement | null>(null);
  const directAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeElementRef = useRef<HTMLAudioElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const filterLowRef = useRef<BiquadFilterNode | null>(null);
  const filterHighRef = useRef<BiquadFilterNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceConnectedRef = useRef(false);

  const playRequestIdRef = useRef(0);
  const isResolvingPlayRef = useRef(false);
  const serverAudioUnavailableRef = useRef(false);
  const idbUrlCacheRef = useRef<Map<string, string>>(new Map());

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [history, setHistory] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepTimerRemaining, setSleepTimerRemaining] = useState<number | null>(null);

  const onSleepExpiredRef = useRef(onSleepTimerExpired);
  onSleepExpiredRef.current = onSleepTimerExpired;
  const onTrackPlayedRef = useRef(onTrackPlayed);
  onTrackPlayedRef.current = onTrackPlayed;
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;

  const stateRef = useRef({
    currentTrack,
    queue,
    history,
    allTracks,
    repeatMode,
    shuffle,
    autoRadio,
    sleepTimerMode,
    playbackRate,
    volume,
    isMuted,
  });
  stateRef.current = {
    currentTrack,
    queue,
    history,
    allTracks,
    repeatMode,
    shuffle,
    autoRadio,
    sleepTimerMode,
    playbackRate,
    volume,
    isMuted,
  };

  const getEqAudioElement = useCallback(() => {
    if (!eqAudioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      eqAudioRef.current = el;
    }
    return eqAudioRef.current;
  }, []);

  const getDirectAudioElement = useCallback(() => {
    if (!directAudioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      directAudioRef.current = el;
    }
    return directAudioRef.current;
  }, []);

  const ensureEqConnected = useCallback(async (el: HTMLAudioElement): Promise<void> => {
    if (sourceConnectedRef.current) {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;

      const ctx = audioCtxRef.current || new AudioContextCtor();
      audioCtxRef.current = ctx;

      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      // Only route HTMLAudioElement through Web Audio if the context is actively running.
      // If the browser/iframe blocks AudioContext, leaving the audio element unbound guarantees native sound still plays!
      if ((ctx.state as string) !== 'running') {
        return;
      }

      const source = ctx.createMediaElementSource(el);
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 180;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 3200;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      source.connect(lowShelf);
      lowShelf.connect(highShelf);
      highShelf.connect(analyser);
      analyser.connect(ctx.destination);

      filterLowRef.current = lowShelf;
      filterHighRef.current = highShelf;
      analyserRef.current = analyser;
      sourceConnectedRef.current = true;
    } catch {
      // Ignore Web Audio failures; native <audio> playback continues audibly
    }
  }, []);

  // Apply EQ preset dynamically
  useEffect(() => {
    const low = filterLowRef.current;
    const high = filterHighRef.current;
    if (!low || !high) return;

    if (eqPreset === 'balanced') {
      low.gain.value = 0;
      high.gain.value = 0;
    } else if (eqPreset === 'acoustic') {
      low.gain.value = 2.5;
      high.gain.value = 3.5;
    } else if (eqPreset === 'bass') {
      low.gain.value = 7;
      high.gain.value = -1;
    } else if (eqPreset === 'lofi') {
      low.gain.value = 3;
      high.gain.value = -6.5;
    }
  }, [eqPreset]);

  // Apply volume & mute to both audio elements
  useEffect(() => {
    const targetVol = isMuted ? 0 : volume;
    if (eqAudioRef.current) eqAudioRef.current.volume = targetVol;
    if (directAudioRef.current) directAudioRef.current.volume = targetVol;
  }, [volume, isMuted]);

  // Apply playbackRate to both audio elements
  useEffect(() => {
    if (eqAudioRef.current) eqAudioRef.current.playbackRate = playbackRate;
    if (directAudioRef.current) directAudioRef.current.playbackRate = playbackRate;
  }, [playbackRate]);

  // Sleep timer countdown effect
  useEffect(() => {
    if (sleepTimerMode !== 'minutes' || sleepTimerRemaining === null) return;
    if (sleepTimerRemaining <= 0) {
      activeElementRef.current?.pause();
      setIsPlaying(false);
      setSleepTimerMode('off');
      setSleepTimerRemaining(null);
      onSleepExpiredRef.current?.();
      return;
    }
    const timerId = window.setInterval(() => {
      setSleepTimerRemaining((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          activeElementRef.current?.pause();
          setIsPlaying(false);
          setSleepTimerMode('off');
          onSleepExpiredRef.current?.();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [sleepTimerMode, sleepTimerRemaining]);

  const setSleepTimerMinutes = useCallback((minutes: number | null) => {
    if (!minutes || minutes <= 0) {
      setSleepTimerMode('off');
      setSleepTimerRemaining(null);
      return;
    }
    setSleepTimerMode('minutes');
    setSleepTimerRemaining(Math.round(minutes * 60));
  }, []);

  const setSleepTimerEndOfTrack = useCallback(() => {
    setSleepTimerMode('end_of_track');
    setSleepTimerRemaining(null);
  }, []);

  const pickNextAutoRadioTrack = useCallback((seedTrack: Track | null): Track | null => {
    const { allTracks: catalog, history: past } = stateRef.current;
    if (catalog.length === 0) return null;
    const recentIds = new Set(past.slice(-10).map((t) => t.id));
    if (seedTrack) recentIds.add(seedTrack.id);

    const candidates = catalog.filter((t) => !recentIds.has(t.id));
    const pool = candidates.length > 0 ? candidates : catalog.filter((t) => t.id !== seedTrack?.id);
    if (pool.length === 0) return catalog[0];

    if (seedTrack) {
      const scored = pool
        .map((t) => {
          let score = 0;
          if (t.genre === seedTrack.genre) score += 3;
          if (t.mood === seedTrack.mood) score += 2;
          if (Math.abs(t.bpm - seedTrack.bpm) <= 15) score += 2;
          return { track: t, score };
        })
        .sort((a, b) => b.score - a.score);
      const topSlice = scored.slice(0, Math.min(6, scored.length));
      return topSlice[Math.floor(Math.random() * topSlice.length)].track;
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }, []);

  const getServerStreamUrl = useCallback(
    (track: Track) =>
      `/api/audio/${encodeURIComponent(track.id)}?bpm=${track.bpm || 88}&genre=${encodeURIComponent(
        track.genre
      )}&mood=${encodeURIComponent(track.mood)}&v=2`,
    []
  );

  const tryPlayOnElement = useCallback(
    async (el: HTMLAudioElement, url: string, reqId: number): Promise<'ok' | 'aborted' | 'not_allowed' | 'failed'> => {
      if (playRequestIdRef.current !== reqId) return 'aborted';

      const isSameOrigin =
        url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:');

      // Pause whichever element is NOT active
      const otherEl = el === eqAudioRef.current ? directAudioRef.current : eqAudioRef.current;
      if (otherEl && !otherEl.paused) {
        otherEl.pause();
      }
      activeElementRef.current = el;

      if (isSameOrigin) {
        void ensureEqConnected(el);
      }

      const { playbackRate: rate, volume: vol, isMuted: muted } = stateRef.current;
      el.src = url;
      el.playbackRate = rate;
      el.volume = muted ? 0 : vol;

      try {
        await el.play();
        if (playRequestIdRef.current !== reqId) {
          el.pause();
          return 'aborted';
        }
        return 'ok';
      } catch (err) {
        if (playRequestIdRef.current !== reqId) return 'aborted';
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          return 'not_allowed';
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'aborted';
        }
        return 'failed';
      }
    },
    [ensureEqConnected]
  );

  const playTrackInternal = useCallback(
    async (track: Track, pushHistory = true) => {
      const reqId = ++playRequestIdRef.current;
      isResolvingPlayRef.current = true;

      try {
        const eqEl = getEqAudioElement();
        const directEl = getDirectAudioElement();
        const prev = stateRef.current.currentTrack;
        if (pushHistory && prev && prev.id !== track.id) {
          setHistory((h) => [...h.slice(-24), prev]);
        }

        setCurrentTrack(track);
        setCurrentTime(0);
        setDuration(track.duration || 0);
        onTrackPlayedRef.current?.(track);

        // Kick AudioContext resume synchronously on user gesture if already created
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }

        let primaryUrl = (track.audioUrl || '').trim();
        const isEmbeddedStream =
          track.sourceType === 'youtube' ||
          track.sourceType === 'soundcloud' ||
          !primaryUrl ||
          primaryUrl.startsWith('/api/audio/');

        if (isEmbeddedStream) {
          primaryUrl = serverAudioUnavailableRef.current
            ? getClientSynthesizedAudioUrl(track)
            : getServerStreamUrl(track);
        } else if (primaryUrl.startsWith('muse-idb://')) {
          const cachedSync =
            idbUrlCacheRef.current.get(track.id) ||
            idbUrlCacheRef.current.get(primaryUrl);
          if (cachedSync) {
            primaryUrl = cachedSync;
          } else {
            const cachedBlobUrl = await getCachedAudioBlobUrl([
              track.id,
              primaryUrl.replace('muse-idb://', ''),
            ]);
            if (playRequestIdRef.current !== reqId) return;
            if (cachedBlobUrl) {
              idbUrlCacheRef.current.set(track.id, cachedBlobUrl);
              idbUrlCacheRef.current.set(primaryUrl, cachedBlobUrl);
              primaryUrl = cachedBlobUrl;
            } else {
              primaryUrl = serverAudioUnavailableRef.current
                ? getClientSynthesizedAudioUrl(track)
                : getServerStreamUrl(track);
            }
          }
        } else if (primaryUrl.startsWith('/uploads/')) {
          const cachedSync = idbUrlCacheRef.current.get(track.id);
          if (cachedSync) {
            primaryUrl = cachedSync;
          } else {
            // Try cached IndexedDB blob in background if /uploads/ fails or returns fallback
            void getCachedAudioBlobUrl([track.id, primaryUrl]).then((blobUrl) => {
              if (blobUrl) idbUrlCacheRef.current.set(track.id, blobUrl);
            });
          }
        }

        const isPrimarySameOrigin =
          primaryUrl.startsWith('/') ||
          primaryUrl.startsWith('data:') ||
          primaryUrl.startsWith('blob:');

        let result = await tryPlayOnElement(
          isPrimarySameOrigin ? eqEl : directEl,
          primaryUrl,
          reqId
        );

        if (result === 'ok') {
          setIsPlaying(true);
          return;
        }
        if (result === 'aborted') return;

        if (result === 'not_allowed') {
          setIsPlaying(false);
          onPlaybackErrorRef.current?.(
            'Trình duyệt đang chờ thao tác bấm Phát. Vui lòng nhấn nút Phát trên thanh trình phát.'
          );
          return;
        }

        // Fallback 1: If /uploads/ failed, try IndexedDB cached audio blob
        if (track.audioUrl?.startsWith('/uploads/')) {
          const cachedBlobUrl =
            idbUrlCacheRef.current.get(track.id) ||
            (await getCachedAudioBlobUrl([track.id, track.audioUrl]));
          if (playRequestIdRef.current !== reqId) return;
          if (cachedBlobUrl) {
            idbUrlCacheRef.current.set(track.id, cachedBlobUrl);
            result = await tryPlayOnElement(eqEl, cachedBlobUrl, reqId);
            if (result === 'ok') {
              setIsPlaying(true);
              return;
            }
            if (result === 'aborted') return;
          }
        }

        // Fallback 2: If server stream hasn't been marked down and wasn't already tried, try /api/audio/
        if (!primaryUrl.startsWith('/api/audio/') && !serverAudioUnavailableRef.current) {
          const srvUrl = getServerStreamUrl(track);
          result = await tryPlayOnElement(eqEl, srvUrl, reqId);
          if (result === 'ok') {
            setIsPlaying(true);
            return;
          }
          if (result === 'aborted') return;
        }

        // Mark server audio stream unavailable if /api/audio failed so future clicks are instant
        if (primaryUrl.startsWith('/api/audio/') || !serverAudioUnavailableRef.current) {
          serverAudioUnavailableRef.current = true;
        }

        // Fallback 3: Guaranteed in-browser synthesized WAV Blob URL (works 100% offline/static)
        const synthUrl = getClientSynthesizedAudioUrl(track);
        result = await tryPlayOnElement(eqEl, synthUrl, reqId);
        if (result === 'ok') {
          setIsPlaying(true);
          return;
        }
        if (result === 'not_allowed') {
          setIsPlaying(false);
          onPlaybackErrorRef.current?.(
            'Trình duyệt đang chờ thao tác bấm Phát. Vui lòng nhấn nút Phát một lần nữa.'
          );
          return;
        }
        if (result !== 'aborted') {
          setIsPlaying(false);
          onPlaybackErrorRef.current?.('Không thể phát bài hát này trên trình duyệt hiện tại.');
        }
      } finally {
        if (playRequestIdRef.current === reqId) {
          isResolvingPlayRef.current = false;
        }
      }
    },
    [
      getEqAudioElement,
      getDirectAudioElement,
      getServerStreamUrl,
      tryPlayOnElement,
    ]
  );

  const playNext = useCallback(() => {
    const {
      queue: q,
      currentTrack: cur,
      repeatMode: rep,
      shuffle: shuf,
      autoRadio: radio,
      allTracks: catalog,
    } = stateRef.current;

    if (q.length > 0) {
      const idx = shuf ? Math.floor(Math.random() * q.length) : 0;
      const next = q[idx];
      setQueue((prevQ) => prevQ.filter((_, i) => i !== idx));
      void playTrackInternal(next, true);
      return;
    }

    if (radio) {
      const nextRadio = pickNextAutoRadioTrack(cur);
      if (nextRadio) {
        void playTrackInternal(nextRadio, true);
        return;
      }
    }

    if (rep === 'all' && catalog.length > 0) {
      const curIdx = cur ? catalog.findIndex((t) => t.id === cur.id) : -1;
      const nextIdx = (curIdx + 1) % catalog.length;
      void playTrackInternal(catalog[nextIdx], true);
      return;
    }

    setIsPlaying(false);
  }, [pickNextAutoRadioTrack, playTrackInternal]);

  const playPrev = useCallback(() => {
    const el = activeElementRef.current;
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const { history: hist } = stateRef.current;
    if (hist.length > 0) {
      const prev = hist[hist.length - 1];
      setHistory((h) => h.slice(0, -1));
      void playTrackInternal(prev, false);
    } else if (el) {
      el.currentTime = 0;
      setCurrentTime(0);
    }
  }, [playTrackInternal]);

  // Attach listeners to BOTH audio elements (only react for whichever element is active)
  useEffect(() => {
    const eqEl = getEqAudioElement();
    const directEl = getDirectAudioElement();

    const bindListeners = (el: HTMLAudioElement) => {
      const onTimeUpdate = () => {
        if (activeElementRef.current !== el) return;
        setCurrentTime(el.currentTime || 0);
      };
      const onLoadedMetadata = () => {
        if (activeElementRef.current !== el) return;
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setDuration(el.duration);
        }
      };
      const onPlaying = () => {
        if (activeElementRef.current !== el) return;
        setIsPlaying(true);
      };
      const onPause = () => {
        if (activeElementRef.current !== el) return;
        if (!isResolvingPlayRef.current) {
          setIsPlaying(false);
        }
      };
      const onEnded = () => {
        if (activeElementRef.current !== el) return;
        if (stateRef.current.sleepTimerMode === 'end_of_track') {
          el.pause();
          setIsPlaying(false);
          setSleepTimerMode('off');
          setSleepTimerRemaining(null);
          onSleepExpiredRef.current?.();
          return;
        }
        if (stateRef.current.repeatMode === 'one') {
          el.currentTime = 0;
          el.play().catch(() => {});
          return;
        }
        playNext();
      };
      const onError = () => {
        if (activeElementRef.current !== el || isResolvingPlayRef.current) return;
        const cur = stateRef.current.currentTrack;
        if (!cur) return;
        // If current src is already a synthesized blob URL, do not loop
        if (el.src.startsWith('blob:')) {
          setIsPlaying(false);
          return;
        }
        serverAudioUnavailableRef.current = true;
        const synthUrl = getClientSynthesizedAudioUrl(cur);
        const eq = getEqAudioElement();
        activeElementRef.current = eq;
        eq.src = synthUrl;
        eq.playbackRate = stateRef.current.playbackRate;
        eq.volume = stateRef.current.isMuted ? 0 : stateRef.current.volume;
        eq.play().then(
          () => setIsPlaying(true),
          () => setIsPlaying(false)
        );
      };

      el.addEventListener('timeupdate', onTimeUpdate);
      el.addEventListener('loadedmetadata', onLoadedMetadata);
      el.addEventListener('playing', onPlaying);
      el.addEventListener('pause', onPause);
      el.addEventListener('ended', onEnded);
      el.addEventListener('error', onError);

      return () => {
        el.removeEventListener('timeupdate', onTimeUpdate);
        el.removeEventListener('loadedmetadata', onLoadedMetadata);
        el.removeEventListener('playing', onPlaying);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('ended', onEnded);
        el.removeEventListener('error', onError);
      };
    };

    const unbindEq = bindListeners(eqEl);
    const unbindDirect = bindListeners(directEl);

    return () => {
      unbindEq();
      unbindDirect();
    };
  }, [getEqAudioElement, getDirectAudioElement, playNext]);

  const togglePlay = useCallback(async () => {
    const cur = stateRef.current.currentTrack;
    if (!cur) {
      if (stateRef.current.allTracks.length > 0) {
        await playTrackInternal(stateRef.current.allTracks[0], false);
      }
      return;
    }

    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    const el = activeElementRef.current || getEqAudioElement();
    if (!el.src || el.error) {
      await playTrackInternal(cur, false);
      return;
    }

    if (el.paused) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        // Re-resolve cleanly via synthesized client audio fallback
        serverAudioUnavailableRef.current = true;
        await playTrackInternal(cur, false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [getEqAudioElement, playTrackInternal]);

  const playTrack = useCallback(
    (track: Track) => {
      if (stateRef.current.currentTrack?.id === track.id) {
        void togglePlay();
      } else {
        void playTrackInternal(track, true);
      }
    },
    [playTrackInternal, togglePlay]
  );

  const playCollection = useCallback(
    (tracks: Track[], startIdx = 0) => {
      if (tracks.length === 0) return;
      const first = tracks[startIdx] || tracks[0];
      const rest = tracks.slice(startIdx + 1);
      setQueue(rest);
      void playTrackInternal(first, true);
    },
    [playTrackInternal]
  );

  const addToQueue = useCallback((track: Track) => {
    setQueue((q) => [...q, track]);
  }, []);

  const seek = useCallback((time: number) => {
    const el = activeElementRef.current;
    if (!el) return;
    const clamped = Math.max(0, Number.isFinite(time) ? time : 0);
    el.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const moveQueueItem = useCallback((index: number, direction: -1 | 1) => {
    setQueue((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const removeQueueItem = useCallback((index: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearQueue = useCallback(() => setQueue([]), []);

  return {
    currentTrack,
    setCurrentTrack,
    queue,
    setQueue,
    isPlaying,
    currentTime,
    duration,
    volume,
    setVolume,
    isMuted,
    setIsMuted,
    playTrack,
    playCollection,
    togglePlay,
    playNext,
    playPrev,
    seek,
    addToQueue,
    moveQueueItem,
    removeQueueItem,
    clearQueue,
    sleepTimerMode,
    sleepTimerRemaining,
    setSleepTimerMinutes,
    setSleepTimerEndOfTrack,
    analyserRef,
  };
}
