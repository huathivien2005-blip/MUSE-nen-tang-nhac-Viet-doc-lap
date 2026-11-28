import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Disc3,
  ExternalLink,
  Eye,
  Headphones,
  Heart,
  ListPlus,
  MessageSquare,
  Music2,
  Pause,
  PenTool,
  Play,
  Send,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { CURATED_ARTISTS } from '../data/catalog';
import { SleepTimerMode } from '../hooks/useAudioEngine';
import { Track, TrackReview } from '../types/music';
import { CoverArtwork } from './CoverArtwork';

interface TrackDetailDrawerProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
  allTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  sleepTimerMode: SleepTimerMode;
  sleepTimerRemaining: number | null;
  isFavorite: boolean;
  onPlayTrack: (track: Track) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onSetSleepTimerMinutes: (minutes: number | null) => void;
  onSetSleepTimerEndOfTrack: () => void;
  onToggleFavorite: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onShareTrack: (track: Track) => void;
  onSelectArtist: (artistId: string) => void;
  onSelectTrack: (track: Track) => void;
  currentUserId: string | null;
  trackReviews: TrackReview[];
  onAddTrackReview: (trackId: string, rating: number, comment: string) => Promise<void>;
  onDeleteTrackReview: (review: TrackReview) => Promise<void>;
  onOpenAuth: () => void;
}

type SuggestTab = 'all' | 'artist' | 'genre' | 'style';

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getYoutubeId(url: string): string | null {
  const match = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/.exec(url);
  return match ? match[1] : null;
}

export const TrackDetailDrawer: React.FC<TrackDetailDrawerProps> = ({
  track,
  isOpen,
  onClose,
  allTracks,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  sleepTimerMode,
  sleepTimerRemaining,
  isFavorite,
  onPlayTrack,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onSetSleepTimerMinutes,
  onSetSleepTimerEndOfTrack,
  onToggleFavorite,
  onOpenPlaylistPicker,
  onShareTrack,
  onSelectArtist,
  onSelectTrack,
  currentUserId,
  trackReviews,
  onAddTrackReview,
  onDeleteTrackReview,
  onOpenAuth,
}) => {
  const [showTimerPanel, setShowTimerPanel] = useState(false);
  const [suggestTab, setSuggestTab] = useState<SuggestTab>('all');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    setReviewRating(5);
    setReviewComment('');
    setReviewError('');
  }, [track?.id]);

  const currentTrackReviews = useMemo(() => {
    if (!track) return [] as TrackReview[];
    return trackReviews.filter((r) => r.trackId === track.id);
  }, [track, trackReviews]);

  const ratingSummary = useMemo(() => {
    if (currentTrackReviews.length === 0) {
      return { avg: 0, count: 0 };
    }
    const total = currentTrackReviews.reduce((acc, r) => acc + r.rating, 0);
    return {
      avg: Math.round((total / currentTrackReviews.length) * 10) / 10,
      count: currentTrackReviews.length,
    };
  }, [currentTrackReviews]);

  const artistInfo = useMemo(() => {
    if (!track) return null;
    return (
      CURATED_ARTISTS.find(
        (a) =>
          a.id === track.artistId ||
          a.name.toLowerCase() === track.artist.toLowerCase()
      ) || null
    );
  }, [track]);

  const recommendations = useMemo(() => {
    if (!track) {
      return { sameArtist: [] as Track[], sameGenre: [] as Track[], sameStyle: [] as Track[] };
    }

    const others = allTracks.filter((t) => t.id !== track.id);

    const sameArtist = others
      .filter(
        (t) =>
          t.artistId === track.artistId ||
          t.artist.toLowerCase() === track.artist.toLowerCase()
      )
      .slice(0, 6);

    const sameArtistIds = new Set(sameArtist.map((t) => t.id));

    const sameGenre = others
      .filter((t) => !sameArtistIds.has(t.id) && t.genre === track.genre)
      .sort((a, b) => {
        const aMood = a.mood === track.mood ? 1 : 0;
        const bMood = b.mood === track.mood ? 1 : 0;
        if (bMood !== aMood) return bMood - aMood;
        return Math.abs(a.bpm - track.bpm) - Math.abs(b.bpm - track.bpm);
      })
      .slice(0, 6);

    const sameGenreIds = new Set(sameGenre.map((t) => t.id));

    const sameStyle = others
      .filter(
        (t) =>
          !sameArtistIds.has(t.id) &&
          !sameGenreIds.has(t.id) &&
          (t.mood === track.mood || Math.abs(t.bpm - track.bpm) <= 14)
      )
      .sort((a, b) => {
        const aScore =
          (a.mood === track.mood ? 3 : 0) + (Math.abs(a.bpm - track.bpm) <= 12 ? 2 : 0);
        const bScore =
          (b.mood === track.mood ? 3 : 0) + (Math.abs(b.bpm - track.bpm) <= 12 ? 2 : 0);
        return bScore - aScore;
      })
      .slice(0, 6);

    return { sameArtist, sameGenre, sameStyle };
  }, [track, allTracks]);

  if (!isOpen || !track) return null;

  const isThisTrackCurrent = currentTrack?.id === track.id;
  const isThisTrackPlaying = isThisTrackCurrent && isPlaying;
  const effectiveDuration = isThisTrackCurrent && duration > 0 ? duration : track.duration || 32;
  const displayedTime = isThisTrackCurrent ? currentTime : 0;
  const progressPct = Math.min(100, Math.max(0, (displayedTime / effectiveDuration) * 100));

  const ytId = track.sourceType === 'youtube' ? getYoutubeId(track.audioUrl) : null;
  const displayAuthor = track.author || track.artist;
  const displayComposer = track.composer || track.artist;

  const sleepTimerActive = sleepTimerMode !== 'off';
  const sleepTimerLabel =
    sleepTimerMode === 'end_of_track'
      ? 'Hết bài'
      : sleepTimerMode === 'minutes' && sleepTimerRemaining !== null
      ? formatDuration(sleepTimerRemaining)
      : 'Hẹn giờ';

  const renderSuggestedRow = (item: Track, badgeText: string) => {
    const active = currentTrack?.id === item.id;
    const playing = active && isPlaying;
    return (
      <div
        key={item.id}
        className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
          active
            ? 'border-[#d92672]/50 bg-[#fdf0f6]/70 dark:bg-[#2a1735]/70'
            : 'border-transparent hover:border-[#eadceb] dark:hover:border-[#362346] hover:bg-[#fdf8fb] dark:hover:bg-[#1f132b]'
        }`}
      >
        <button
          type="button"
          onClick={() => onPlayTrack(item)}
          aria-label={playing ? `Tạm dừng ${item.title}` : `Phát ${item.title}`}
          className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 group border border-[#eadceb] dark:border-[#362346]"
        >
          <CoverArtwork
            src={item.coverUrl}
            seed={item.coverSeed || item.id}
            title={item.title}
          />
          <div
            className={`absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity ${
              playing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {playing ? (
              <Pause className="w-4 h-4 text-white fill-current" />
            ) : (
              <Play className="w-4 h-4 text-white fill-current" />
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTrack(item)}
          className="flex-1 min-w-0 text-left"
        >
          <div className="text-sm font-semibold text-[#1f1229] dark:text-white truncate hover:text-[#c21867] dark:hover:text-[#f472b6]">
            {item.title}
          </div>
          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
            {item.artist} · {badgeText}
          </div>
        </button>

        <span className="text-[11px] font-mono-tabular text-[#8c7198] dark:text-[#a188ad] shrink-0">
          {item.bpm} BPM
        </span>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết bài hát và lời nhạc"
    >
      <div className="w-full max-w-xl h-full bg-white dark:bg-[#160e1f] border-l border-[#eadceb] dark:border-[#322040] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#eadceb] dark:border-[#322040]">
          <span className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6]">
            Chi tiết tác phẩm & lời bài hát
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Track Cover + Artist Avatar + Title */}
          <div className="flex flex-col sm:flex-row gap-5 items-start">
            <button
              type="button"
              onClick={() => (isThisTrackCurrent ? onTogglePlay() : onPlayTrack(track))}
              aria-label={isThisTrackPlaying ? 'Tạm dừng' : 'Phát bài hát'}
              className="relative w-36 h-36 rounded-2xl overflow-hidden shrink-0 group border border-[#eadceb] dark:border-[#362346]"
            >
              <CoverArtwork
                src={track.coverUrl}
                seed={track.coverSeed || track.id}
                title={track.title}
              />
              <div
                className={`absolute inset-0 bg-black/35 flex items-center justify-center transition-opacity ${
                  isThisTrackPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white flex items-center justify-center shadow-lg">
                  {isThisTrackPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </div>
              </div>
            </button>

            <div className="space-y-2.5 min-w-0 flex-1">
              <h2 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-white leading-tight">
                {track.title}
              </h2>

              {/* Artist Avatar + Name */}
              <button
                type="button"
                onClick={() => {
                  onSelectArtist(track.artistId);
                  onClose();
                }}
                className="flex items-center gap-2.5 group text-left"
              >
                <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#3a254b]">
                  <CoverArtwork
                    seed={artistInfo?.coverSeed || track.artistId}
                    title={track.artist}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#c21867] dark:text-[#f472b6] group-hover:underline truncate">
                    {track.artist}
                  </div>
                  {artistInfo && (
                    <div className="text-[11px] text-[#7a6085] dark:text-[#b79ec3] truncate">
                      {artistInfo.origin} · {artistInfo.universityOrScene}
                    </div>
                  )}
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#7a6085] dark:text-[#b79ec3] font-mono-tabular">
                <span>
                  {track.genre} · {track.mood} · {track.bpm} BPM · {formatDuration(track.duration)}
                </span>
                <span className="inline-flex items-center gap-1 text-[#d92672] dark:text-[#f472b6] font-semibold">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {ratingSummary.count > 0
                      ? `${ratingSummary.avg.toFixed(1)} (${ratingSummary.count} đánh giá)`
                      : 'Chưa có đánh giá'}
                  </span>
                </span>
              </div>

              {track.isCommunityUpload && (
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular text-[#563f61] dark:text-[#cbb5d6]">
                  <span className="inline-flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5 text-[#9333ea]" />
                    <span>{track.plays || 0} lượt nghe</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-[#d92672]" />
                    <span>{track.views || 0} lượt xem</span>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Inline Playback Controls (Play / Pause / Skip / Progress) */}
          <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-[#fdf9fc] dark:bg-[#1d1227] p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Bài trước"
                  className="p-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#241631] text-[#3a2548] dark:text-[#e9daf0] hover:border-[#d92672] transition-colors"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={() => (isThisTrackCurrent ? onTogglePlay() : onPlayTrack(track))}
                  aria-label={isThisTrackPlaying ? 'Tạm dừng' : 'Phát bài hát'}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity"
                >
                  {isThisTrackPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Tạm dừng</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>{isThisTrackCurrent ? 'Tiếp tục phát' : 'Phát ngay'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Bài tiếp theo"
                  className="p-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#241631] text-[#3a2548] dark:text-[#e9daf0] hover:border-[#d92672] transition-colors"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>

              <div className="text-xs font-mono-tabular text-[#7a6085] dark:text-[#b79ec3]">
                {formatDuration(displayedTime)} / {formatDuration(effectiveDuration)}
              </div>
            </div>

            {/* Seek Slider */}
            <div className="relative h-2 rounded-full bg-[#eadceb] dark:bg-[#322040] overflow-hidden cursor-pointer">
              <div
                className="h-full bg-gradient-to-r from-[#d92672] to-[#9333ea] transition-[width] duration-100"
                style={{ width: `${progressPct}%` }}
              />
              <input
                type="range"
                min={0}
                max={effectiveDuration}
                step={0.5}
                value={Math.min(displayedTime, effectiveDuration)}
                onChange={(e) => {
                  if (!isThisTrackCurrent) {
                    onPlayTrack(track);
                  }
                  onSeek(Number(e.target.value));
                }}
                aria-label="Tua tiến độ bài hát"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

          {/* Action Strip: Favorite, Playlist, Share, Sleep Timer */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(track)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isFavorite
                  ? 'border-[#d92672] bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f9a8d4]'
                  : 'border-[#e3d2e6] dark:border-[#3a254b] text-[#563f61] dark:text-[#cbb5d6] hover:border-[#d92672]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'Đã yêu thích' : 'Yêu thích'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPlaylistPicker(track)}
              className="px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] hover:border-[#d92672] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Thêm vào playlist</span>
            </button>

            <button
              type="button"
              onClick={() => onShareTrack(track)}
              className="px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] hover:border-[#d92672] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Chia sẻ bài hát</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTimerPanel(!showTimerPanel)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                sleepTimerActive
                  ? 'border-[#9333ea] bg-[#f5efff] dark:bg-[#2a173d] text-[#7e22ce] dark:text-[#d8b4fe]'
                  : 'border-[#e3d2e6] dark:border-[#3a254b] text-[#563f61] dark:text-[#cbb5d6] hover:border-[#9333ea]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">{sleepTimerLabel}</span>
            </button>
          </div>

          {/* Sleep Timer Selector Panel */}
          {showTimerPanel && (
            <div className="rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf9fc] dark:bg-[#1e1329] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1f1229] dark:text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#9333ea]" />
                  <span>Hẹn giờ tắt nhạc</span>
                </span>
                {sleepTimerActive && (
                  <button
                    type="button"
                    onClick={() => onSetSleepTimerMinutes(null)}
                    className="text-xs text-[#c21867] hover:underline"
                  >
                    Hủy hẹn giờ
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[5, 15, 30, 45, 60].map((mins) => {
                  const isCurrentPreset =
                    sleepTimerMode === 'minutes' &&
                    sleepTimerRemaining !== null &&
                    Math.ceil(sleepTimerRemaining / 60) === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onSetSleepTimerMinutes(mins)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isCurrentPreset
                          ? 'bg-[#9333ea] text-white'
                          : 'bg-white dark:bg-[#271835] border border-[#eadceb] dark:border-[#3a254b] text-[#563f61] dark:text-[#cbb5d6] hover:border-[#9333ea]'
                      }`}
                    >
                      {mins} phút
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={onSetSleepTimerEndOfTrack}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    sleepTimerMode === 'end_of_track'
                      ? 'bg-[#9333ea] text-white'
                      : 'bg-white dark:bg-[#271835] border border-[#eadceb] dark:border-[#3a254b] text-[#563f61] dark:text-[#cbb5d6] hover:border-[#9333ea]'
                  }`}
                >
                  Hết bài này
                </button>
                <button
                  type="button"
                  onClick={() => onSetSleepTimerMinutes(null)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    sleepTimerMode === 'off'
                      ? 'bg-[#d92672] text-white'
                      : 'bg-white dark:bg-[#271835] border border-[#eadceb] dark:border-[#3a254b] text-[#563f61] dark:text-[#cbb5d6]'
                  }`}
                >
                  Tắt
                </button>
              </div>
            </div>
          )}

          {/* Author, Composer & Metadata Credits */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-[#fdf9fc] dark:bg-[#1c1126]">
            <div className="flex items-start gap-2.5">
              <PenTool className="w-4 h-4 text-[#d92672] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad]">Tác giả</div>
                <div className="text-xs font-semibold text-[#1f1229] dark:text-white truncate">
                  {displayAuthor}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Music2 className="w-4 h-4 text-[#9333ea] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad]">
                  Người soạn nhạc
                </div>
                <div className="text-xs font-semibold text-[#1f1229] dark:text-white truncate">
                  {displayComposer}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Disc3 className="w-4 h-4 text-[#c21867] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad]">Album / EP</div>
                <div className="text-xs font-semibold text-[#1f1229] dark:text-white truncate">
                  {track.album}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <User className="w-4 h-4 text-[#7e22ce] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad]">Phát hành</div>
                <div className="text-xs font-semibold text-[#1f1229] dark:text-white font-mono-tabular">
                  {track.releaseDate}
                </div>
              </div>
            </div>
          </div>

          {/* Optional YouTube / SoundCloud embed view if user pasted an external embed track */}
          {track.sourceType === 'youtube' && ytId && (
            <div className="rounded-xl overflow-hidden border border-[#eadceb] dark:border-[#362346]">
              <iframe
                title={track.title}
                className="w-full aspect-video"
                src={`https://www.youtube.com/embed/${ytId}`}
                allow="autoplay; encrypted-media"
                allowFullScreen
              />
            </div>
          )}

          {track.sourceType === 'soundcloud' && (
            <div className="p-4 rounded-xl border border-[#eadceb] dark:border-[#362346] bg-[#fdf9fc] dark:bg-[#20142b] flex items-center justify-between gap-3">
              <span className="text-xs text-[#563f61] dark:text-[#cbb5d6]">
                Nguồn nhúng SoundCloud
              </span>
              <a
                href={track.audioUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-[#c21867] inline-flex items-center gap-1 hover:underline"
              >
                <span>Mở trên SoundCloud</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* Lyrics */}
          <div className="pt-2 border-t border-[#efe3f0] dark:border-[#2e1e3d]">
            <h3 className="text-xs font-semibold text-[#7a6085] dark:text-[#b79ec3] mb-3">
              Lời bài hát / ghi chú tác giả
            </h3>
            <div className="whitespace-pre-line text-sm leading-7 text-[#2b1a36] dark:text-[#ebe0f2] bg-[#fdf9fc] dark:bg-[#1a1123] rounded-2xl p-4 border border-[#efe3f0] dark:border-[#2e1e3d]">
              {track.lyrics || 'Tác phẩm nhạc không lời hoặc chưa có lời bài hát đi kèm.'}
            </div>
          </div>

          {/* Comments & Star Ratings */}
          <div className="pt-4 border-t border-[#efe3f0] dark:border-[#2e1e3d] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#9333ea]" />
                <span>Bình luận & đánh giá bài hát ({ratingSummary.count})</span>
              </h3>
              {ratingSummary.count > 0 && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c21867] dark:text-[#f472b6] font-mono-tabular">
                  <Star className="w-4 h-4 fill-current" />
                  <span>{ratingSummary.avg.toFixed(1)} / 5.0</span>
                </div>
              )}
            </div>

            {!currentUserId ? (
              <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-[#fdf9fc] dark:bg-[#1c1126] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#6e5579] dark:text-[#b79ec3]">
                  Đăng nhập để chấm sao và gửi bình luận cho ca khúc này.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95"
                >
                  Đăng nhập ngay
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setReviewError('');
                  if (!reviewComment.trim()) {
                    setReviewError('Vui lòng nhập nội dung bình luận.');
                    return;
                  }
                  setSubmittingReview(true);
                  try {
                    await onAddTrackReview(track.id, reviewRating, reviewComment);
                    setReviewComment('');
                    setReviewRating(5);
                  } catch (err) {
                    setReviewError(
                      err instanceof Error ? err.message : 'Không thể gửi bình luận.'
                    );
                  } finally {
                    setSubmittingReview(false);
                  }
                }}
                className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-[#fdf9fc] dark:bg-[#1c1126] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#563f61] dark:text-[#cbb5d6]">
                    Đánh giá của bạn
                  </span>
                  <div className="flex items-center gap-1" role="group" aria-label="Chọn số sao">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => setReviewRating(starVal)}
                        aria-label={`${starVal} sao`}
                        className="p-1 transition-transform hover:scale-110"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            starVal <= reviewRating
                              ? 'text-[#d92672] fill-[#d92672]'
                              : 'text-[#d8c8de] dark:text-[#453159]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-1.5 text-xs font-mono-tabular font-semibold text-[#c21867] dark:text-[#f472b6]">
                      {reviewRating}/5
                    </span>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  maxLength={1000}
                  placeholder="Chia sẻ cảm nhận của bạn về giai điệu, ca từ hoặc bản phối..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#140d1c] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:border-[#d92672]"
                />

                {reviewError && (
                  <p className="text-xs text-[#c21867] dark:text-[#f9a8d4]">{reviewError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingReview ? 'Đang gửi...' : 'Gửi bình luận'}</span>
                  </button>
                </div>
              </form>
            )}

            {currentTrackReviews.length === 0 ? (
              <p className="text-xs text-[#8c7198] dark:text-[#a188ad]">
                Chưa có bình luận nào cho tác phẩm này. Hãy là người đầu tiên chia sẻ cảm nhận!
              </p>
            ) : (
              <div className="space-y-2.5">
                {currentTrackReviews.map((rev) => {
                  const isOwner = currentUserId === rev.authorId;
                  const formattedDate = new Date(rev.createdAt).toLocaleDateString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  });
                  return (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-[#efe3f0] dark:border-[#2e1e3d] bg-white dark:bg-[#1a1123] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#d92672] to-[#9333ea] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {rev.authorName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1f1229] dark:text-white truncate">
                              {rev.authorName}
                            </div>
                            <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad] font-mono-tabular">
                              {formattedDate}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating
                                    ? 'text-[#d92672] fill-[#d92672]'
                                    : 'text-[#e3d2e6] dark:text-[#362346]'
                                }`}
                              />
                            ))}
                          </div>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => onDeleteTrackReview(rev)}
                              aria-label="Xóa bình luận"
                              className="p-1 text-[#8c7198] hover:text-[#c21867] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-[#3a2548] dark:text-[#e2d4ec] whitespace-pre-line">
                        {rev.comment}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Related Recommendations: Same Artist, Same Genre, Same Music Style */}
          <div className="pt-4 border-t border-[#efe3f0] dark:border-[#2e1e3d] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#d92672]" />
                <span>Đề xuất dành cho bạn</span>
              </h3>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'Tất cả'],
                  ['artist', `Cùng nghệ sĩ (${recommendations.sameArtist.length})`],
                  ['genre', `Cùng thể loại (${recommendations.sameGenre.length})`],
                  ['style', `Cùng phong cách (${recommendations.sameStyle.length})`],
                ] as [SuggestTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSuggestTab(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    suggestTab === key
                      ? 'bg-[#d92672] text-white'
                      : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-5">
              {(suggestTab === 'all' || suggestTab === 'artist') &&
                recommendations.sameArtist.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6]">
                      Cùng nghệ sĩ · {track.artist}
                    </div>
                    <div className="space-y-1">
                      {(suggestTab === 'all'
                        ? recommendations.sameArtist.slice(0, 3)
                        : recommendations.sameArtist
                      ).map((item) => renderSuggestedRow(item, item.genre))}
                    </div>
                  </div>
                )}

              {(suggestTab === 'all' || suggestTab === 'genre') &&
                recommendations.sameGenre.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#9333ea] dark:text-[#d8b4fe]">
                      Cùng thể loại · {track.genre}
                    </div>
                    <div className="space-y-1">
                      {(suggestTab === 'all'
                        ? recommendations.sameGenre.slice(0, 3)
                        : recommendations.sameGenre
                      ).map((item) => renderSuggestedRow(item, item.mood))}
                    </div>
                  </div>
                )}

              {(suggestTab === 'all' || suggestTab === 'style') &&
                recommendations.sameStyle.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#7a6085] dark:text-[#cbb5d6]">
                      Cùng phong cách · {track.mood}
                    </div>
                    <div className="space-y-1">
                      {(suggestTab === 'all'
                        ? recommendations.sameStyle.slice(0, 3)
                        : recommendations.sameStyle
                      ).map((item) => renderSuggestedRow(item, `${item.genre} · ${item.mood}`))}
                    </div>
                  </div>
                )}

              {recommendations.sameArtist.length === 0 &&
                recommendations.sameGenre.length === 0 &&
                recommendations.sameStyle.length === 0 && (
                  <p className="text-xs text-[#8c7198] dark:text-[#a188ad]">
                    Chưa có bài hát tương đồng khác trong kho nhạc.
                  </p>
                )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
