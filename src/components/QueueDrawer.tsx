import React from 'react';
import { ArrowDown, ArrowUp, Play, Radio, Trash2, X } from 'lucide-react';
import { Track } from '../types/music';
import { CoverArtwork } from './CoverArtwork';

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack: Track | null;
  queue: Track[];
  autoRadio: boolean;
  onToggleAutoRadio: () => void;
  onPlayTrack: (track: Track) => void;
  onMoveQueueItem: (index: number, direction: -1 | 1) => void;
  onRemoveQueueItem: (index: number) => void;
  onClearQueue: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  isOpen,
  onClose,
  currentTrack,
  queue,
  autoRadio,
  onToggleAutoRadio,
  onPlayTrack,
  onMoveQueueItem,
  onRemoveQueueItem,
  onClearQueue,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Hàng chờ phát nhạc"
    >
      <div className="w-full max-w-md h-full bg-white dark:bg-[#160e1f] border-l border-[#eadceb] dark:border-[#322040] flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#eadceb] dark:border-[#322040]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1f1229] dark:text-white">
              Hàng chờ phát nhạc
            </h2>
            <p className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
              {queue.length} bài tiếp theo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 border-b border-[#efe3f0] dark:border-[#2e1e3d] bg-[#fdf9fc] dark:bg-[#1d1328]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Radio className="w-4 h-4 text-[#d92672] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#1f1229] dark:text-white">
                  Radio tự động theo gu
                </div>
                <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
                  Tự động gợi ý & nối tiếp các bài cùng thể loại / BPM
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAutoRadio}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                autoRadio
                  ? 'bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white'
                  : 'border border-[#e3d2e6] dark:border-[#3a254b] text-[#6e5579] dark:text-[#b79ec3]'
              }`}
            >
              {autoRadio ? 'Đang bật' : 'Đã tắt'}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {currentTrack && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
                Đang phát
              </div>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#fdf0f6] dark:bg-[#2a1735] border border-[#f5cbe0] dark:border-[#4b235c]">
                <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
                  <CoverArtwork
                    src={currentTrack.coverUrl}
                    seed={currentTrack.coverSeed || currentTrack.id}
                    title={currentTrack.title}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#1f1229] dark:text-white truncate">
                    {currentTrack.title}
                  </div>
                  <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
                    {currentTrack.artist} · {currentTrack.bpm} BPM
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
                Tiếp theo trong hàng chờ
              </span>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="text-xs text-[#c21867] hover:underline"
                >
                  Xóa hàng chờ
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8c7198] dark:text-[#a188ad]">
                Hàng chờ đang trống. Hãy chọn thêm bài hát hoặc bật Radio tự động để âm nhạc không ngắt quãng.
              </div>
            ) : (
              <div className="space-y-1.5">
                {queue.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#fdf5fa] dark:hover:bg-[#221530] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(item)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 relative group">
                        <CoverArtwork
                          src={item.coverUrl}
                          seed={item.coverSeed || item.id}
                          title={item.title}
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-4 h-4 text-white fill-current" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[#1f1229] dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
                          {item.artist} · {item.bpm} BPM
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveQueueItem(idx, -1)}
                        aria-label="Đưa lên"
                        className="p-1.5 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queue.length - 1}
                        onClick={() => onMoveQueueItem(idx, 1)}
                        aria-label="Đưa xuống"
                        className="p-1.5 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveQueueItem(idx)}
                        aria-label="Xóa khỏi hàng chờ"
                        className="p-1.5 rounded-lg text-[#7a6085] hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
