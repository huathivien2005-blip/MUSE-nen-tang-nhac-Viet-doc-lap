import React from 'react';
import {
  Edit3,
  Eye,
  Headphones,
  Heart,
  ListEnd,
  ListPlus,
  Pause,
  Play,
  Share2,
  Trash2,
} from 'lucide-react';
import { Track } from '../types/music';
import { CoverArtwork } from './CoverArtwork';

interface TrackRowProps {
  track: Track;
  index?: number;
  isActive: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  canEdit?: boolean;
  onPlay: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onShare: (track: Track) => void;
  onSelectArtist?: (artistId: string) => void;
  onOpenDetail?: (track: Track) => void;
  onEdit?: (track: Track) => void;
  onDelete?: (track: Track) => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isActive,
  isPlaying,
  isFavorite,
  canEdit,
  onPlay,
  onToggleFavorite,
  onAddToQueue,
  onOpenPlaylistPicker,
  onShare,
  onSelectArtist,
  onOpenDetail,
  onEdit,
  onDelete,
}) => {
  return (
    <div
      className={`group flex items-center gap-3 sm:gap-4 px-3 py-2.5 rounded-xl transition-colors ${
        isActive
          ? 'bg-[#fdf0f6] dark:bg-[#2a1735]'
          : 'hover:bg-[#fdf7fb] dark:hover:bg-[#1e1329]'
      }`}
    >
      {typeof index === 'number' && (
        <span className="w-6 text-right text-xs font-mono-tabular text-[#8c7198] dark:text-[#a188ad] shrink-0">
          {String(index + 1).padStart(2, '0')}
        </span>
      )}

      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isActive && isPlaying ? `Tạm dừng ${track.title}` : `Phát ${track.title}`}
        className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346]"
      >
        <CoverArtwork
          src={track.coverUrl}
          seed={track.coverSeed || track.id}
          title={track.title}
        />
        <div
          className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
            isActive ? 'opacity-100' : 'opacity-65 sm:opacity-0 sm:group-hover:opacity-100'
          }`}
        >
          {isActive && isPlaying ? (
            <Pause className="w-4 h-4 text-white fill-current" />
          ) : (
            <Play className="w-4 h-4 text-white fill-current ml-0.5" />
          )}
        </div>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (onOpenDetail ? onOpenDetail(track) : onPlay(track))}
            className={`text-sm font-semibold truncate text-left hover:underline ${
              isActive
                ? 'text-[#c21867] dark:text-[#f472b6]'
                : 'text-[#1f1229] dark:text-white'
            }`}
          >
            {track.title}
          </button>
          {track.isCommunityUpload && (
            <span className="text-[11px] font-medium text-[#9333ea] dark:text-[#d8b4fe] shrink-0">
              Cộng đồng
            </span>
          )}
        </div>
        <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate flex items-center gap-1.5 mt-0.5">
          {onSelectArtist ? (
            <button
              type="button"
              onClick={() => onSelectArtist(track.artistId)}
              className="hover:text-[#c21867] dark:hover:text-[#f472b6] hover:underline truncate"
            >
              {track.artist}
            </button>
          ) : (
            <span className="truncate">{track.artist}</span>
          )}
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{track.genre}</span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span className="hidden sm:inline shrink-0">{track.mood}</span>
          {track.isCommunityUpload && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-[#9333ea] dark:text-[#d8b4fe] shrink-0">
                <Headphones className="w-3 h-3" />
                <span>{track.plays || 0} lượt nghe</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-[#c21867] dark:text-[#f472b6] shrink-0">
                <Eye className="w-3 h-3" />
                <span>{track.views || 0} lượt xem</span>
              </span>
            </>
          )}
        </div>
      </div>

      <div className="hidden md:block text-xs font-mono-tabular text-[#8c7198] dark:text-[#a188ad] w-16 text-right shrink-0">
        {track.bpm} BPM
      </div>

      <div className="hidden sm:block text-xs font-mono-tabular text-[#8c7198] dark:text-[#a188ad] w-12 text-right shrink-0">
        {formatDuration(track.duration)}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={isActive && isPlaying ? `Tạm dừng ${track.title}` : `Phát ${track.title}`}
          title={isActive && isPlaying ? 'Tạm dừng' : 'Phát bài hát'}
          className={`p-2 rounded-lg transition-colors ${
            isActive
              ? 'text-[#d92672] bg-[#fdf0f6] dark:bg-[#311635]'
              : 'text-[#563f61] dark:text-[#cbb5d6] hover:text-[#d92672]'
          }`}
        >
          {isActive && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleFavorite(track)}
          aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
          title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
          className={`p-2 rounded-lg transition-colors ${
            isFavorite
              ? 'text-[#d92672]'
              : 'text-[#8c7198] hover:text-[#d92672]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => onAddToQueue(track)}
          aria-label="Thêm vào hàng chờ"
          title="Thêm vào hàng chờ"
          className="p-2 rounded-lg text-[#8c7198] hover:text-[#1f1229] dark:hover:text-white transition-colors"
        >
          <ListEnd className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onOpenPlaylistPicker(track)}
          aria-label="Thêm vào playlist"
          title="Thêm vào playlist"
          className="hidden sm:inline-flex p-2 rounded-lg text-[#8c7198] hover:text-[#1f1229] dark:hover:text-white transition-colors"
        >
          <ListPlus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onShare(track)}
          aria-label="Chia sẻ"
          title="Chia sẻ"
          className="hidden lg:inline-flex p-2 rounded-lg text-[#8c7198] hover:text-[#1f1229] dark:hover:text-white transition-colors"
        >
          <Share2 className="w-4 h-4" />
        </button>

        {canEdit && onEdit && (
          <button
            type="button"
            onClick={() => onEdit(track)}
            aria-label="Chỉnh sửa bài hát"
            title="Chỉnh sửa bài hát"
            className="p-2 rounded-lg text-[#9333ea] hover:bg-[#f5efff] dark:hover:bg-[#2a173d] transition-colors"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        )}

        {canEdit && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(track)}
            aria-label="Xóa bài hát"
            title="Xóa bài hát"
            className="p-2 rounded-lg text-[#8c7198] hover:text-rose-600 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
