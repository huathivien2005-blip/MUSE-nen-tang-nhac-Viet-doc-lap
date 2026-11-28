import React, { useState } from 'react';
import {
  Activity,
  Clock,
  FileText,
  Heart,
  ListMusic,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SleepTimerMode } from '../hooks/useAudioEngine';
import { EQPreset, RepeatMode, Track } from '../types/music';
import { AudioVisualizer, VisualizerMode } from './AudioVisualizer';
import { CoverArtwork } from './CoverArtwork';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  autoRadio: boolean;
  playbackRate: number;
  eqPreset: EQPreset;
  queueCount: number;
  isFavorite: boolean;
  sleepTimerMode: SleepTimerMode;
  sleepTimerRemaining: number | null;
  onSetSleepTimerMinutes: (minutes: number | null) => void;
  onSetSleepTimerEndOfTrack: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleAutoRadio: () => void;
  onChangePlaybackRate: (rate: number) => void;
  onChangeEqPreset: (preset: EQPreset) => void;
  onToggleFavorite: (track: Track) => void;
  onOpenQueue: () => void;
  onOpenDetail: () => void;
  onShareTrack: (track: Track) => void;
  analyserRef?: React.RefObject<AnalyserNode | null>;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffle,
  repeatMode,
  autoRadio,
  playbackRate,
  eqPreset,
  queueCount,
  isFavorite,
  sleepTimerMode,
  sleepTimerRemaining,
  onSetSleepTimerMinutes,
  onSetSleepTimerEndOfTrack,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleAutoRadio,
  onChangePlaybackRate,
  onChangeEqPreset,
  onToggleFavorite,
  onOpenQueue,
  onOpenDetail,
  onShareTrack,
  analyserRef,
}) => {
  const [showAudioOptions, setShowAudioOptions] = useState(false);
  const [visualizerEnabled, setVisualizerEnabled] = useState(true);
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>('bars');

  if (!currentTrack) return null;

  const effectiveDuration = duration > 0 ? duration : currentTrack.duration || 32;
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  return (
    <footer className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#160d1f]/95 backdrop-blur-md border-t border-[#eadceb] dark:border-[#322040]">
      {/* Thin Seek Track at top edge on mobile & desktop */}
      <div className="relative h-1 w-full bg-[#f1e4f3] dark:bg-[#2a1a38] group cursor-pointer">
        <div
          className="h-full bg-gradient-to-r from-[#d92672] to-[#9333ea] transition-[width] duration-100"
          style={{ width: `${progressPct}%` }}
        />
        <input
          type="range"
          min={0}
          max={effectiveDuration}
          step={0.5}
          value={Math.min(currentTime, effectiveDuration)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Tua thời gian phát nhạc"
          className="absolute inset-0 w-full h-3 -top-1 opacity-0 cursor-pointer"
        />
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 sm:gap-4">
        {/* Zone 1: Track Info */}
        <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-initial md:w-[240px] lg:w-[270px]">
          <button
            type="button"
            onClick={onOpenDetail}
            className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346] relative group"
            aria-label="Xem lời bài hát và thông tin"
          >
            <CoverArtwork
              src={currentTrack.coverUrl}
              seed={currentTrack.coverSeed || currentTrack.id}
              title={currentTrack.title}
            />
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={onOpenDetail}
              className="text-sm font-semibold text-[#1f1229] dark:text-white truncate block max-w-full hover:text-[#c21867] dark:hover:text-[#f472b6] text-left"
            >
              {currentTrack.title}
            </button>
            <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
              {currentTrack.artist} · {currentTrack.bpm} BPM
            </div>
          </div>

          {visualizerEnabled && (
            <AudioVisualizer
              analyserRef={analyserRef}
              isPlaying={isPlaying}
              bpm={currentTrack.bpm}
              mode={visualizerMode}
              onToggleMode={() =>
                setVisualizerMode((m) => (m === 'bars' ? 'wave' : 'bars'))
              }
              barCount={10}
              className="md:hidden w-12 h-7 shrink-0"
            />
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(currentTrack)}
            aria-label={isFavorite ? 'Bỏ yêu thích' : 'Lưu vào yêu thích'}
            className={`p-2 rounded-lg transition-colors shrink-0 ${
              isFavorite
                ? 'text-[#d92672]'
                : 'text-[#8c7198] hover:text-[#d92672]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Zone 1.5: Live Audio Visualizer (Desktop & Tablet) */}
        {visualizerEnabled && (
          <AudioVisualizer
            analyserRef={analyserRef}
            isPlaying={isPlaying}
            bpm={currentTrack.bpm}
            mode={visualizerMode}
            onToggleMode={() =>
              setVisualizerMode((m) => (m === 'bars' ? 'wave' : 'bars'))
            }
            barCount={22}
            className="hidden md:block w-28 lg:w-40 xl:w-52 h-9 shrink-0"
          />
        )}

        {/* Zone 2: Transport Controls */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Phát ngẫu nhiên"
              className={`hidden sm:inline-flex p-2 rounded-lg transition-colors ${
                shuffle
                  ? 'text-[#d92672] bg-[#fdf0f6] dark:bg-[#311635]'
                  : 'text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Bài trước"
              className="p-2 rounded-lg text-[#3a2548] dark:text-[#e9daf0] hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
              className="w-10 h-10 rounded-full bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white flex items-center justify-center hover:opacity-95 transition-opacity"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Bài tiếp theo"
              className="p-2 rounded-lg text-[#3a2548] dark:text-[#e9daf0] hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label="Chế độ lặp lại"
              className={`hidden sm:inline-flex p-2 rounded-lg transition-colors ${
                repeatMode !== 'off'
                  ? 'text-[#9333ea] bg-[#f5efff] dark:bg-[#2a173d]'
                  : 'text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono-tabular text-[#8c7198] dark:text-[#a188ad]">
            <span>{formatTime(currentTime)}</span>
            <span>/</span>
            <span>{formatTime(effectiveDuration)}</span>
          </div>
        </div>

        {/* Zone 3: Audio Options, Queue, Lyrics, Share */}
        <div className="flex items-center gap-1 sm:gap-2 relative shrink-0">
          <button
            type="button"
            onClick={onToggleAutoRadio}
            title="Radio tự động"
            aria-label="Radio tự động"
            className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              autoRadio
                ? 'bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f9a8d4]'
                : 'text-[#7a6085] hover:bg-[#f7eef6] dark:hover:bg-[#261834]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Radio</span>
          </button>

          <button
            type="button"
            onClick={onOpenDetail}
            aria-label="Lời bài hát"
            title="Lời bài hát & chi tiết"
            className="hidden sm:inline-flex p-2 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors"
          >
            <FileText className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onShareTrack(currentTrack)}
            aria-label="Chia sẻ bài hát"
            title="Chia sẻ bài hát"
            className="hidden sm:inline-flex p-2 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenQueue}
            aria-label="Mở hàng chờ"
            title="Hàng chờ phát nhạc"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors whitespace-nowrap"
          >
            <ListMusic className="w-4 h-4" />
            <span className="font-mono-tabular">{queueCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAudioOptions(!showAudioOptions)}
            aria-label="Tùy chọn phát lại âm thanh"
            title="Tùy chọn phát lại âm thanh & hẹn giờ"
            className={`inline-flex items-center gap-1 p-2 rounded-lg transition-colors ${
              showAudioOptions || sleepTimerMode !== 'off'
                ? 'bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f9a8d4]'
                : 'text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white hover:bg-[#f7eef6] dark:hover:bg-[#261834]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {sleepTimerMode !== 'off' && (
              <span className="text-[11px] font-mono-tabular">
                {sleepTimerMode === 'end_of_track'
                  ? '1 bài'
                  : sleepTimerRemaining !== null
                  ? formatTime(sleepTimerRemaining)
                  : ''}
              </span>
            )}
          </button>

          <div className="hidden xl:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
              className="p-1.5 text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Âm lượng"
              className="w-20 accent-[#d92672] cursor-pointer"
            />
          </div>

          {/* Audio Playback Options Popover */}
          {showAudioOptions && (
            <div className="absolute bottom-14 right-0 w-72 rounded-2xl bg-white dark:bg-[#191022] border border-[#eadceb] dark:border-[#322040] p-4 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1f1229] dark:text-white">
                  Tùy chọn phát lại âm thanh
                </span>
                <button
                  type="button"
                  onClick={() => setShowAudioOptions(false)}
                  className="text-xs text-[#8c7198] hover:text-[#1f1229] dark:hover:text-white"
                >
                  Đóng
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
                  Tốc độ phát (nhạc / podcast / sách nói)
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[0.75, 1, 1.25, 1.5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => onChangePlaybackRate(r)}
                      className={`py-1.5 rounded-lg text-xs font-mono-tabular font-medium transition-colors ${
                        playbackRate === r
                          ? 'bg-[#d92672] text-white'
                          : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
                  Hiệu ứng âm sắc (EQ)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['balanced', 'Cân bằng'],
                      ['acoustic', 'Acoustic ấm'],
                      ['bass', 'Bass sâu'],
                      ['lofi', 'Lo-fi vinyl'],
                    ] as [EQPreset, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeEqPreset(key)}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors ${
                        eqPreset === key
                          ? 'bg-[#9333ea] text-white'
                          : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#efe3f0] dark:border-[#2e1e3d]">
                <div className="flex items-center justify-between text-xs text-[#7a6085] dark:text-[#b79ec3]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#9333ea]" />
                    <span>Hẹn giờ tắt nhạc</span>
                  </span>
                  {sleepTimerMode !== 'off' && (
                    <span className="font-mono-tabular text-[#c21867] dark:text-[#f472b6] font-semibold">
                      {sleepTimerMode === 'end_of_track'
                        ? 'Hết bài'
                        : sleepTimerRemaining !== null
                        ? formatTime(sleepTimerRemaining)
                        : ''}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[15, 30, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onSetSleepTimerMinutes(mins)}
                      className={`py-1 rounded-lg text-[11px] font-medium transition-colors ${
                        sleepTimerMode === 'minutes' &&
                        sleepTimerRemaining !== null &&
                        Math.ceil(sleepTimerRemaining / 60) === mins
                          ? 'bg-[#9333ea] text-white'
                          : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      {mins}p
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      sleepTimerMode === 'off'
                        ? onSetSleepTimerEndOfTrack()
                        : onSetSleepTimerMinutes(null)
                    }
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      sleepTimerMode === 'end_of_track'
                        ? 'bg-[#9333ea] text-white'
                        : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                    }`}
                  >
                    {sleepTimerMode === 'off' ? 'Hết bài' : 'Tắt'}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#efe3f0] dark:border-[#2e1e3d]">
                <div className="flex items-center gap-1 text-xs text-[#7a6085] dark:text-[#b79ec3]">
                  <Activity className="w-3.5 h-3.5 text-[#d92672]" />
                  <span>Sóng âm thanh (visualizer)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setVisualizerEnabled(true);
                      setVisualizerMode('bars');
                    }}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      visualizerEnabled && visualizerMode === 'bars'
                        ? 'bg-[#d92672] text-white'
                        : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                    }`}
                  >
                    Sóng cột
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVisualizerEnabled(true);
                      setVisualizerMode('wave');
                    }}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      visualizerEnabled && visualizerMode === 'wave'
                        ? 'bg-[#9333ea] text-white'
                        : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                    }`}
                  >
                    Dải sóng
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisualizerEnabled(false)}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      !visualizerEnabled
                        ? 'bg-[#d92672] text-white'
                        : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                    }`}
                  >
                    Tắt
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#efe3f0] dark:border-[#2e1e3d]">
                <span className="text-xs text-[#563f61] dark:text-[#cbb5d6]">
                  Radio tự động
                </span>
                <button
                  type="button"
                  onClick={onToggleAutoRadio}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                    autoRadio
                      ? 'bg-[#d92672] text-white'
                      : 'bg-[#f6edf5] dark:bg-[#241631] text-[#6e5579]'
                  }`}
                >
                  {autoRadio ? 'Bật' : 'Tắt'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};
