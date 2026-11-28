import React, { useState } from 'react';
import { Check, FolderPlus, Plus, X } from 'lucide-react';
import { Playlist, Track } from '../types/music';

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetTrack: Track | null;
  userPlaylists: Playlist[];
  onCreatePlaylist: (title: string, description: string, mood: string, initialTrackId?: string) => Promise<void>;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => Promise<void>;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isOpen,
  onClose,
  targetTrack,
  userPlaylists,
  onCreatePlaylist,
  onToggleTrackInPlaylist,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mood, setMood] = useState('Lãng mạn');
  const [creating, setCreating] = useState(false);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await onCreatePlaylist(title.trim(), description.trim(), mood, targetTrack?.id);
      setTitle('');
      setDescription('');
      if (!targetTrack) onClose();
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý danh sách phát"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#191022] border border-[#eadceb] dark:border-[#322040] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#eadceb] dark:border-[#322040]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1f1229] dark:text-white">
              {targetTrack ? 'Thêm vào playlist' : 'Tạo playlist mới'}
            </h2>
            {targetTrack && (
              <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate max-w-[280px]">
                {targetTrack.title} · {targetTrack.artist}
              </p>
            )}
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

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {targetTrack && userPlaylists.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#6e5579] dark:text-[#b79ec3]">
                Playlist của bạn
              </p>
              <div className="space-y-2">
                {userPlaylists.map((pl) => {
                  const hasTrack = pl.trackIds.includes(targetTrack.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => onToggleTrackInPlaylist(pl.id, targetTrack.id)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#eadceb] dark:border-[#362346] hover:border-[#d92672] text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#1f1229] dark:text-white truncate">
                          {pl.title}
                        </div>
                        <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
                          {pl.trackIds.length} bài hát · {pl.mood}
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          hasTrack
                            ? 'bg-[#d92672] text-white'
                            : 'border border-[#d8c4dd] dark:border-[#49325c] text-[#7a6085]'
                        }`}
                      >
                        {hasTrack ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-3 pt-1">
            <p className="text-xs font-medium text-[#6e5579] dark:text-[#b79ec3] flex items-center gap-1.5">
              <FolderPlus className="w-3.5 h-3.5 text-[#d92672]" />
              <span>Tạo danh sách phát mới</span>
            </p>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên playlist (ví dụ: Đêm khuya Đà Lạt)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn cho playlist (tùy chọn)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
            />
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
            >
              <option value="Lãng mạn">Tâm trạng: Lãng mạn</option>
              <option value="Hoài niệm">Tâm trạng: Hoài niệm</option>
              <option value="Thư giãn">Tâm trạng: Thư giãn</option>
              <option value="Mưa rơi">Tâm trạng: Mưa rơi</option>
              <option value="Suy tư">Tâm trạng: Suy tư</option>
              <option value="Năng lượng">Tâm trạng: Năng lượng</option>
            </select>
            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              {creating ? 'Đang tạo...' : 'Tạo playlist'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
