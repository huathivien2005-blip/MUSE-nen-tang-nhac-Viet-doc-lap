import React, { useState } from 'react';
import { ListPlus, Play, Send, Sparkles, X } from 'lucide-react';
import { extractErrorMessage, safeParseResponse } from '../lib/safeJson';
import { AiMoodRecommendation, Track } from '../types/music';
import { CoverArtwork } from './CoverArtwork';

interface AiMoodDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  allTracks: Track[];
  onPlayTrack: (track: Track) => void;
  onPlayQueue: (tracks: Track[]) => void;
  onSaveAsPlaylist: (title: string, mood: string, trackIds: string[]) => Promise<void>;
}

const QUICK_MOODS = [
  'Ngồi quán cà phê Đà Lạt ngắm mưa, hơi nhớ người yêu cũ',
  '2 giờ sáng ôn thi ở ký túc xá, cần nhạc lo-fi dịu êm tập trung',
  'Hoàng hôn hồng tím trên sân thượng, muốn nghe dream pop mơ màng',
  'Chuyến xe cuối tuần đi biển cùng hội bạn, cần nhạc indie vui tươi',
  'Đang suy tư về tuổi trẻ, muốn nghe underground rap tự sự nhẹ nhàng',
];

export const AiMoodDrawer: React.FC<AiMoodDrawerProps> = ({
  isOpen,
  onClose,
  allTracks,
  onPlayTrack,
  onPlayQueue,
  onSaveAsPlaylist,
}) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AiMoodRecommendation | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!isOpen) return null;

  const matchedTracks = result
    ? result.recommendedTrackIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
    : [];

  const handleRecommend = async (customPrompt?: string) => {
    const query = (customPrompt ?? prompt).trim();
    if (!query) return;
    if (customPrompt) setPrompt(customPrompt);
    setError('');
    setSavedNotice(false);
    setLoading(true);
    try {
      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moodPrompt: query,
          catalogSummary: allTracks.map((t) => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            genre: t.genre,
            mood: t.mood,
            bpm: t.bpm,
            contentType: t.contentType,
          })),
        }),
      });
      const parsed = await safeParseResponse<AiMoodRecommendation & { error?: string }>(res);
      if (!parsed.ok || !parsed.data) {
        throw new Error(extractErrorMessage(parsed, 'Không thể lấy gợi ý từ AI.'));
      }
      setResult(parsed.data as AiMoodRecommendation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ AI.');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePlaylist = async () => {
    if (!result || matchedTracks.length === 0) return;
    await onSaveAsPlaylist(
      result.suggestedPlaylistTitle,
      result.moodSummary,
      matchedTracks.map((t) => t.id)
    );
    setSavedNotice(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="MUSE AI gợi ý nhạc theo tâm trạng"
    >
      <div className="w-full max-w-lg h-full bg-white dark:bg-[#160e1f] border-l border-[#eadceb] dark:border-[#322040] flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#eadceb] dark:border-[#322040]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
              Gợi ý nhạc theo tâm trạng
            </h2>
            <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
              Kể cho MUSE nghe cảm xúc hiện tại của bạn
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="space-y-3">
            <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6]">
              Bạn đang cảm thấy thế nào hoặc đang ở đâu?
            </label>
            <div className="flex gap-2">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ví dụ: Đang đi xe buýt về nhà lúc hoàng hôn, lòng hơi chênh vênh..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#110a18] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672] resize-none"
              />
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={() => handleRecommend()}
                aria-label="Gửi gợi ý tâm trạng"
                className="px-4 rounded-xl bg-gradient-to-br from-[#d92672] to-[#9333ea] text-white font-medium hover:opacity-95 transition-opacity disabled:opacity-50 flex items-center justify-center shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
              Hoặc chọn nhanh một khung cảnh
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleRecommend(m)}
                  className="text-left px-3 py-2 rounded-xl border border-[#eadceb] dark:border-[#362346] bg-[#fdf9fc] dark:bg-[#20142b] hover:border-[#d92672] text-xs text-[#4b3556] dark:text-[#dccae6] transition-colors"
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {loading && (
            <div className="p-5 rounded-2xl border border-[#eadceb] dark:border-[#362346] bg-[#fdf9fc] dark:bg-[#20142b] space-y-3 animate-pulse">
              <div className="h-4 w-1/2 rounded bg-[#ebd8ee] dark:bg-[#322040]" />
              <div className="h-3 w-full rounded bg-[#ebd8ee] dark:bg-[#322040]" />
              <div className="h-3 w-4/5 rounded bg-[#ebd8ee] dark:bg-[#322040]" />
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          {result && !loading && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl border border-[#ebd3eb] dark:border-[#3d2552] bg-gradient-to-br from-[#fdf2f8] to-[#f5f3ff] dark:from-[#26142c] dark:to-[#1d1330] space-y-2.5">
                <div className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{result.moodSummary}</span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#1f1229] dark:text-white">
                  {result.suggestedPlaylistTitle}
                </h3>
                <p className="text-sm text-[#4a3556] dark:text-[#d8c4e4] leading-relaxed">
                  {result.curatorNote}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => matchedTracks.length > 0 && onPlayQueue(matchedTracks)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Phát danh sách này</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePlaylist}
                    disabled={savedNotice}
                    className="px-4 py-2 rounded-xl border border-[#d92672] text-[#c21867] dark:text-[#f9a8d4] text-xs font-medium hover:bg-white/60 dark:hover:bg-[#311635] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ListPlus className="w-3.5 h-3.5" />
                    <span>{savedNotice ? 'Đã lưu vào playlist' : 'Lưu thành playlist'}</span>
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#efe3f0] dark:divide-[#2e1e3d]">
                {matchedTracks.map((track, idx) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    className="w-full py-3 flex items-center gap-3 text-left hover:bg-[#fdf5fa] dark:hover:bg-[#221530] px-2 rounded-xl transition-colors"
                  >
                    <span className="w-5 text-xs font-mono-tabular text-[#8c7198]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
                      <CoverArtwork
                        src={track.coverUrl}
                        seed={track.coverSeed || track.id}
                        title={track.title}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[#1f1229] dark:text-white truncate">
                        {track.title}
                      </div>
                      <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
                        {track.artist} · {track.genre} · {track.bpm} BPM
                      </div>
                    </div>
                    <Play className="w-4 h-4 text-[#d92672] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
