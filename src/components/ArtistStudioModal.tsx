import React, { useEffect, useState } from 'react';
import { CheckCircle2, Globe, ImagePlus, Music2, Save, UploadCloud, X } from 'lucide-react';
import { GENRES, MOODS } from '../data/catalog';
import { extractErrorMessage, safeParseResponse } from '../lib/safeJson';
import { saveAudioBlobToVault } from '../lib/trackVault';
import { ContentType, SourceType, Track } from '../types/music';

interface ArtistStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultArtistName: string;
  editingTrack?: Track | null;
  authProvider?: 'firebase-google' | 'local-account';
  onSwitchToGoogle?: () => Promise<void>;
  onSaveTrack: (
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
  ) => Promise<void>;
}

async function compressCoverToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        URL.revokeObjectURL(objUrl);
        resolve(dataUrl.length <= 38000 ? dataUrl : null);
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    img.src = objUrl;
  });
}

function readAudioAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result && result.length <= 680000 ? result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export const ArtistStudioModal: React.FC<ArtistStudioModalProps> = ({
  isOpen,
  onClose,
  defaultArtistName,
  editingTrack,
  authProvider,
  onSwitchToGoogle,
  onSaveTrack,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState(defaultArtistName);
  const [author, setAuthor] = useState('');
  const [composer, setComposer] = useState('');
  const [album, setAlbum] = useState('Đĩa đơn độc lập');
  const [genre, setGenre] = useState<string>(GENRES[0]);
  const [mood, setMood] = useState<string>(MOODS[0]);
  const [bpm, setBpm] = useState(92);
  const [duration, setDuration] = useState(210);
  const [lyrics, setLyrics] = useState('');
  const [sourceType, setSourceType] = useState<SourceType>('mp3');
  const [audioUrl, setAudioUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [contentType, setContentType] = useState<ContentType>('music');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (editingTrack) {
      setTitle(editingTrack.title);
      setArtist(editingTrack.artist);
      setAuthor(editingTrack.author || '');
      setComposer(editingTrack.composer || '');
      setAlbum(editingTrack.album || 'Đĩa đơn độc lập');
      setGenre(editingTrack.genre);
      setMood(editingTrack.mood);
      setBpm(editingTrack.bpm);
      setDuration(editingTrack.duration);
      setLyrics(editingTrack.lyrics || '');
      setSourceType(editingTrack.sourceType);
      setAudioUrl(editingTrack.audioUrl);
      setCoverUrl(editingTrack.coverUrl || '');
      setContentType(editingTrack.contentType);
    } else {
      setTitle('');
      setArtist(defaultArtistName);
      setAuthor('');
      setComposer('');
      setAlbum('Đĩa đơn độc lập');
      setGenre(GENRES[0]);
      setMood(MOODS[0]);
      setBpm(92);
      setDuration(210);
      setLyrics('');
      setSourceType('mp3');
      setAudioUrl('');
      setCoverUrl('');
      setContentType('music');
    }
    setError('');
  }, [editingTrack, defaultArtistName, isOpen]);

  if (!isOpen) return null;

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingAudio(true);
    try {
      let resolvedUrl = '';
      if (file.size <= 500 * 1024) {
        const inlineUrl = await readAudioAsDataUrl(file);
        if (inlineUrl) {
          resolvedUrl = inlineUrl;
        }
      }
      if (!resolvedUrl) {
        try {
          const formData = new FormData();
          formData.append('audio', file);
          const res = await fetch('/api/upload-audio', { method: 'POST', body: formData });
          const parsed = await safeParseResponse<{ url?: string; error?: string }>(res);
          if (parsed.ok && parsed.data?.url) {
            resolvedUrl = parsed.data.url;
          } else if (parsed.isNonJsonError) {
            // Static preview fallback: play & persist full audio directly from IndexedDB
            resolvedUrl = `muse-idb://media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          } else {
            throw new Error(extractErrorMessage(parsed, 'Tải tệp âm thanh thất bại.'));
          }
        } catch (uploadErr) {
          if (uploadErr instanceof Error && uploadErr.message.includes('Tải tệp')) {
            throw uploadErr;
          }
          resolvedUrl = `muse-idb://media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        }
      }

      // Persist original audio file in IndexedDB vault so playback survives container restarts
      const cleanIdbKey = resolvedUrl.startsWith('muse-idb://')
        ? resolvedUrl.replace('muse-idb://', '')
        : '';
      await saveAudioBlobToVault(
        [resolvedUrl, cleanIdbKey, editingTrack?.id || ''].filter(Boolean),
        file
      );

      setAudioUrl(resolvedUrl);
      setSourceType('mp3');

      // Read actual audio duration using temporary Audio element
      const tempPreviewUrl = resolvedUrl.startsWith('muse-idb://')
        ? URL.createObjectURL(file)
        : resolvedUrl;
      const tempAudio = new Audio(tempPreviewUrl);
      tempAudio.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(tempAudio.duration) && tempAudio.duration > 1) {
          setDuration(Math.round(tempAudio.duration));
        }
        if (resolvedUrl.startsWith('muse-idb://')) {
          URL.revokeObjectURL(tempPreviewUrl);
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải tệp âm thanh.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingCover(true);
    try {
      const compactDataUrl = await compressCoverToDataUrl(file);
      if (compactDataUrl) {
        setCoverUrl(compactDataUrl);
        return;
      }
      const formData = new FormData();
      formData.append('cover', file);
      const res = await fetch('/api/upload-cover', { method: 'POST', body: formData });
      const parsed = await safeParseResponse<{ url?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.url) {
        throw new Error(extractErrorMessage(parsed, 'Tải ảnh bìa thất bại.'));
      }
      setCoverUrl(parsed.data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải ảnh bìa.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tên tác phẩm.');
      return;
    }
    setError('');
    setSaving(true);

    try {
      let resolvedUrl = audioUrl.trim();
      let resolvedSource = sourceType;
      if (!resolvedUrl) {
        const tempId = editingTrack?.id || `community-${Date.now()}`;
        resolvedUrl = `/api/audio/${tempId}?bpm=${bpm}&genre=${encodeURIComponent(
          genre
        )}&mood=${encodeURIComponent(mood)}`;
        resolvedSource = 'muse-stream';
      } else if (resolvedUrl.includes('soundcloud.com')) {
        resolvedSource = 'soundcloud';
      } else if (resolvedUrl.includes('youtube.com') || resolvedUrl.includes('youtu.be')) {
        resolvedSource = 'youtube';
      }

      await onSaveTrack(
        {
          title: title.trim(),
          artist: artist.trim() || defaultArtistName,
          author: author.trim() || artist.trim() || defaultArtistName,
          composer: composer.trim() || artist.trim() || defaultArtistName,
          album: album.trim() || 'Đĩa đơn độc lập',
          genre,
          mood,
          bpm: Math.max(40, Math.min(240, Math.round(Number(bpm) || 92))),
          duration: Math.max(10, Math.min(14400, Math.round(Number(duration) || 210))),
          lyrics: lyrics.trim(),
          audioUrl: resolvedUrl,
          sourceType: resolvedSource,
          coverUrl: coverUrl.trim() || undefined,
          contentType,
          isPublic: true,
        },
        editingTrack?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu tác phẩm.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingTrack ? 'Chỉnh sửa bài hát' : 'Đăng tải nhạc lên MUSE'}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#191022] border border-[#eadceb] dark:border-[#322040] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#eadceb] dark:border-[#322040]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-[#f9eff7]">
              {editingTrack ? 'Chỉnh sửa tác phẩm đã đăng' : 'Đăng tải tác phẩm mới lên MUSE'}
            </h2>
            <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#d92672]" />
              <span>Chế độ công khai: Mọi người nghe đều có thể xem, tìm kiếm và phát ngay</span>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {authProvider === 'firebase-google' ? (
            <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                Đang lưu vĩnh viễn trên <strong>Cloud Firestore</strong>: tác phẩm sẽ luôn tồn tại sau khi thoát ứng dụng và hiển thị trên mọi thiết bị.
              </span>
            </div>
          ) : (
            authProvider === 'local-account' && (
              <div className="p-3.5 rounded-xl border border-[#d92672]/30 bg-[#fdf2f8] dark:bg-[#2a1530] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#563f61] dark:text-[#e9d5f5] leading-relaxed flex-1 min-w-[220px]">
                  <strong className="text-[#c21867] dark:text-[#f9a8d4]">Lưu trữ bền vững trên MUSE:</strong>{' '}
                  Bài hát sẽ được lưu trên máy chủ và sao lưu tự động trên thiết bị để không bị mất khi thoát ứng dụng. Đăng nhập Google nếu muốn đồng bộ đám mây trên nhiều thiết bị khác nhau.
                </div>
                {onSwitchToGoogle && (
                  <button
                    type="button"
                    onClick={() => void onSwitchToGoogle()}
                    className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 shrink-0"
                  >
                    Đăng nhập Google
                  </button>
                )}
              </div>
            )
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Tên bài hát / tập nội dung *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Đêm mưa sân ký túc"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Nghệ sĩ trình bày *
              </label>
              <input
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Nghệ danh của bạn"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Tác giả (viết lời / nguyên tác)
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Bỏ trống nếu trùng nghệ sĩ trình bày"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Người soạn nhạc / phối khí
              </label>
              <input
                type="text"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                placeholder="Bỏ trống nếu trùng nghệ sĩ trình bày"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Loại nội dung
              </label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as ContentType)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              >
                <option value="music">Bài hát</option>
                <option value="podcast">Podcast</option>
                <option value="audiobook">Sách nói</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Thể loại
              </label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Tâm trạng
              </label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Album / EP
              </label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Nhịp độ (BPM)
              </label>
              <input
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm font-mono-tabular text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Thời lượng (giây)
              </label>
              <input
                type="number"
                min={10}
                max={14400}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm font-mono-tabular text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>
          </div>

          {/* Audio Source Upload or URL */}
          <div className="p-4 rounded-xl border border-[#eadceb] dark:border-[#362346] bg-[#fdf9fc] dark:bg-[#20142b] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1f1229] dark:text-white flex items-center gap-1.5">
                <Music2 className="w-4 h-4 text-[#d92672]" />
                Nguồn phát âm thanh (tệp MP3/WAV hoặc URL)
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d92672] text-white text-xs font-medium cursor-pointer hover:opacity-90 transition-opacity">
                <UploadCloud className="w-3.5 h-3.5" />
                <span>{uploadingAudio ? 'Đang tải...' : 'Tải file nhạc lên'}</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <input
              type="text"
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="Hoặc dán link MP3 / SoundCloud / YouTube (bỏ trống để dùng bản hòa âm MUSE theo BPM)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#130c1b] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
            />
          </div>

          {/* Cover Image Upload or URL */}
          <div className="p-4 rounded-xl border border-[#eadceb] dark:border-[#362346] bg-[#fdf9fc] dark:bg-[#20142b] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1f1229] dark:text-white flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4 text-[#9333ea]" />
                Ảnh bìa album (tùy chọn)
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d92672] text-[#c21867] dark:text-[#f9a8d4] text-xs font-medium cursor-pointer hover:bg-[#fdf0f6] dark:hover:bg-[#311635] transition-colors">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{uploadingCover ? 'Đang tải ảnh...' : 'Chọn ảnh từ máy'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="Hoặc dán URL ảnh bìa (nếu bỏ trống MUSE sẽ tự tạo bìa nghệ thuật hồng tím)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#130c1b] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
              Lời bài hát / Mô tả nội dung
            </label>
            <textarea
              rows={4}
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              placeholder="Nhập lời bài hát hoặc câu chuyện phía sau tác phẩm..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
            />
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] hover:bg-[#f7eef6] dark:hover:bg-[#261834] transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || uploadingAudio || uploadingCover}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Đang lưu công khai...'
                  : editingTrack
                  ? 'Lưu thay đổi'
                  : 'Phát hành công khai'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
