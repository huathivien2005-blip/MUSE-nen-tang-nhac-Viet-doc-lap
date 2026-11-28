import { useCallback, useEffect, useRef, useState } from 'react';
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
}: UseAudioEngineOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filterLowRef = useRef<BiquadFilterNode | null>(null);
  const filterHighRef = useRef<BiquadFilterNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceConnectedRef = useRef(false);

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

  const stateRef = useRef({
    currentTrack,
    queue,
    history,
    allTracks,
    repeatMode,
    shuffle,
    autoRadio,
    sleepTimerMode,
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
  };

  const ensureAudioElement = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const setupEqGraph = useCallback((el: HTMLAudioElement, isSameOrigin: boolean) => {
    if (!isSameOrigin || sourceConnectedRef.current) return;
    try {
      const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;
      const ctx = audioCtxRef.current || new AudioContextCtor();
      audioCtxRef.current = ctx;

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
      // Ignore if media element cannot bind Web Audio; native playback continues cleanly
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

  // Apply volume & mute
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // Apply playbackRate
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate]);

  // Sleep timer countdown effect
  useEffect(() => {
    if (sleepTimerMode !== 'minutes' || sleepTimerRemaining === null) return;
    if (sleepTimerRemaining <= 0) {
      const el = audioRef.current;
      if (el) el.pause();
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
          const el = audioRef.current;
          if (el) el.pause();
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

  const playTrackInternal = useCallback(
    async (track: Track, pushHistory = true) => {
      const el = ensureAudioElement();
      const prev = stateRef.current.currentTrack;
      if (pushHistory && prev && prev.id !== track.id) {
        setHistory((h) => [...h.slice(-24), prev]);
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      onTrackPlayedRef.current?.(track);

      // Resolve safe playable URL (YouTube/SoundCloud external URLs fall back cleanly to MUSE synthesized stream for uninterrupted audio)
      let url = track.audioUrl;
      if (
        track.sourceType === 'youtube' ||
        track.sourceType === 'soundcloud' ||
        !url
      ) {
        url = `/api/audio/${track.id}?bpm=${track.bpm}&genre=${encodeURIComponent(
          track.genre
        )}&mood=${encodeURIComponent(track.mood)}&v=2`;
      } else if (url.startsWith('muse-idb://')) {
        const cachedBlobUrl = await getCachedAudioBlobUrl([track.id, url.replace('muse-idb://', '')]);
        url =
          cachedBlobUrl ||
          `/api/audio/${track.id}?bpm=${track.bpm}&genre=${encodeURIComponent(
            track.genre
          )}&mood=${encodeURIComponent(track.mood)}&v=2`;
      } else if (url.startsWith('/uploads/')) {
        const cachedBlobUrl = await getCachedAudioBlobUrl([track.id, url]);
        if (cachedBlobUrl) {
          try {
            const headRes = await fetch(url, { method: 'HEAD' });
            if (!headRes.ok || headRes.headers.get('X-Muse-Fallback') === '1') {
              url = cachedBlobUrl;
            }
          } catch {
            url = cachedBlobUrl;
          }
        }
      }

      const isSameOrigin =
        url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:');
      if (isSameOrigin) {
        setupEqGraph(el, true);
      }

      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }

      el.pause();
      el.src = url;
      el.playbackRate = playbackRate;
      el.volume = isMuted ? 0 : volume;
      el.load();

      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        // Fallback to guaranteed MUSE audio stream if external MP3 fails
        const fallbackUrl = `/api/audio/${track.id}?bpm=${track.bpm}&genre=${encodeURIComponent(
          track.genre
        )}&mood=${encodeURIComponent(track.mood)}&v=2`;
        if (el.src !== window.location.origin + fallbackUrl) {
          el.src = fallbackUrl;
          el.load();
          try {
            await el.play();
            setIsPlaying(true);
          } catch {
            setIsPlaying(false);
          }
        } else {
          setIsPlaying(false);
        }
      }
    },
    [ensureAudioElement, setupEqGraph, playbackRate, isMuted, volume]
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
      playTrackInternal(next, true);
      return;
    }

    if (radio) {
      const nextRadio = pickNextAutoRadioTrack(cur);
      if (nextRadio) {
        playTrackInternal(nextRadio, true);
        return;
      }
    }

    if (rep === 'all' && catalog.length > 0) {
      const curIdx = cur ? catalog.findIndex((t) => t.id === cur.id) : -1;
      const nextIdx = (curIdx + 1) % catalog.length;
      playTrackInternal(catalog[nextIdx], true);
      return;
    }

    setIsPlaying(false);
  }, [pickNextAutoRadioTrack, playTrackInternal]);

  const playPrev = useCallback(() => {
    const el = audioRef.current;
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const { history: hist } = stateRef.current;
    if (hist.length > 0) {
      const prev = hist[hist.length - 1];
      setHistory((h) => h.slice(0, -1));
      playTrackInternal(prev, false);
    } else if (el) {
      el.currentTime = 0;
      setCurrentTime(0);
    }
  }, [playTrackInternal]);

  // Attach audio event listeners
  useEffect(() => {
    const el = ensureAudioElement();

    const onTimeUpdate = () => setCurrentTime(el.currentTime || 0);
    const onLoadedMetadata = () => setDuration(el.duration || 0);
    const onEnded = () => {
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
      const cur = stateRef.current.currentTrack;
      if (!cur) return;
      const fallbackUrl = `/api/audio/${cur.id}?bpm=${cur.bpm}&genre=${encodeURIComponent(
        cur.genre
      )}&mood=${encodeURIComponent(cur.mood)}&v=2`;
      if (!el.src.includes(`/api/audio/${cur.id}`)) {
        el.src = fallbackUrl;
        el.load();
        el.play().catch(() => {});
      }
    };

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);

    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onError);
    };
  }, [ensureAudioElement, playNext]);

  const togglePlay = useCallback(async () => {
    const el = ensureAudioElement();
    if (!stateRef.current.currentTrack) {
      if (stateRef.current.allTracks.length > 0) {
        await playTrackInternal(stateRef.current.allTracks[0], false);
      }
      return;
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (el.paused) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [ensureAudioElement, playTrackInternal]);

  const playTrack = useCallback(
    (track: Track) => {
      if (stateRef.current.currentTrack?.id === track.id) {
        togglePlay();
      } else {
        playTrackInternal(track, true);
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
      playTrackInternal(first, true);
    },
    [playTrackInternal]
  );

  const addToQueue = useCallback((track: Track) => {
    setQueue((q) => [...q, track]);
  }, []);

  const seek = useCallback((time: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = time;
    setCurrentTime(time);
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
