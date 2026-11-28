import React, { useMemo, useState } from 'react';
import { MessageSquareHeart, Send, Star, Trash2 } from 'lucide-react';
import { PlatformReview } from '../types/music';

interface PlatformReviewsSectionProps {
  reviews: PlatformReview[];
  currentUserId: string | null;
  onAddReview: (rating: number, aspect: string, comment: string) => Promise<void>;
  onDeleteReview: (review: PlatformReview) => Promise<void>;
  onOpenAuth: () => void;
}

const ASPECT_OPTIONS = ['Tổng thể', 'Chất lượng nhạc', 'Giao diện', 'Tính năng'];

export const PlatformReviewsSection: React.FC<PlatformReviewsSectionProps> = ({
  reviews,
  currentUserId,
  onAddReview,
  onDeleteReview,
  onOpenAuth,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [aspect, setAspect] = useState<string>('Tổng thể');
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const summary = useMemo(() => {
    if (reviews.length === 0) {
      return { avg: 0, count: 0, countsByStar: [0, 0, 0, 0, 0] };
    }
    const countsByStar = [0, 0, 0, 0, 0];
    let total = 0;
    for (const r of reviews) {
      total += r.rating;
      const idx = Math.min(5, Math.max(1, Math.round(r.rating))) - 1;
      countsByStar[idx] += 1;
    }
    return {
      avg: Math.round((total / reviews.length) * 10) / 10,
      count: reviews.length,
      countsByStar,
    };
  }, [reviews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!comment.trim()) {
      setError('Vui lòng nhập nhận xét của bạn về nền tảng MUSE.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddReview(rating, aspect, comment);
      setComment('');
      setRating(5);
      setAspect('Tổng thể');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đánh giá.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
            <MessageSquareHeart className="w-5 h-5 text-[#d92672]" />
            <span>Đánh giá cộng đồng về nền tảng MUSE</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#7a6085] dark:text-[#b79ec3] mt-1">
            Góp ý trải nghiệm nghe nhạc, chất lượng âm thanh và các tính năng bạn mong muốn trên MUSE
          </p>
        </div>

        <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022]">
          <div className="flex items-center gap-1 text-[#d92672]">
            <Star className="w-5 h-5 fill-current" />
            <span className="text-xl font-semibold font-mono-tabular text-[#1f1229] dark:text-white">
              {summary.count > 0 ? summary.avg.toFixed(1) : '—'}
            </span>
          </div>
          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] leading-tight">
            <div className="font-medium text-[#1f1229] dark:text-white">Trên 5.0 sao</div>
            <div className="font-mono-tabular">{summary.count} lượt đánh giá</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form + Rating Distribution */}
        <div className="lg:col-span-5 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-5">
          {summary.count > 0 && (
            <div className="space-y-1.5 pb-4 border-b border-[#efe3f0] dark:border-[#2c1c3b]">
              {[5, 4, 3, 2, 1].map((starNum) => {
                const cnt = summary.countsByStar[starNum - 1];
                const pct = summary.count > 0 ? Math.round((cnt / summary.count) * 100) : 0;
                return (
                  <div key={starNum} className="flex items-center gap-2.5 text-xs">
                    <span className="w-9 font-mono-tabular text-[#563f61] dark:text-[#cbb5d6] inline-flex items-center gap-0.5">
                      {starNum}
                      <Star className="w-3 h-3 text-[#d92672] fill-[#d92672]" />
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-[#f4e8f3] dark:bg-[#271835] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#d92672] to-[#9333ea]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono-tabular text-[#8c7198] dark:text-[#a188ad]">
                      {cnt}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {!currentUserId ? (
            <div className="space-y-3 text-center py-3">
              <p className="text-xs text-[#6e5579] dark:text-[#b79ec3] leading-relaxed">
                Đăng nhập tài khoản MUSE hoặc Google để chấm điểm và gửi nhận xét về nền tảng.
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95"
              >
                Đăng nhập để đánh giá
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1f1229] dark:text-white">
                  Chấm điểm MUSE
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="Đánh giá sao nền tảng">
                  {[1, 2, 3, 4, 5].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRating(val)}
                      aria-label={`${val} sao`}
                      className="p-1 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          val <= rating
                            ? 'text-[#d92672] fill-[#d92672]'
                            : 'text-[#d8c8de] dark:text-[#453159]'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-1.5 text-xs font-mono-tabular font-semibold text-[#c21867] dark:text-[#f472b6]">
                    {rating}/5
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6]">
                  Khía cạnh đánh giá
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAspect(opt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        aspect === opt
                          ? 'bg-[#9333ea] text-white'
                          : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                placeholder="Điều bạn yêu thích nhất trên MUSE hoặc tính năng bạn muốn cải thiện..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:border-[#d92672]"
              />

              {error && (
                <p className="text-xs text-[#c21867] dark:text-[#f9a8d4]">{error}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Đang gửi...' : 'Gửi đánh giá nền tảng'}</span>
              </button>
            </form>
          )}
        </div>

        {/* Review Cards */}
        <div className="lg:col-span-7 space-y-3">
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-10 text-center text-xs text-[#8c7198] dark:text-[#a188ad]">
              Chưa có đánh giá nào về nền tảng. Hãy chia sẻ cảm nhận đầu tiên của bạn!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {reviews.slice(0, 8).map((rev) => {
                const isOwner = currentUserId === rev.authorId;
                const formattedDate = new Date(rev.createdAt).toLocaleDateString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                });
                return (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#d92672] to-[#9333ea] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {rev.authorName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1f1229] dark:text-white truncate">
                              {rev.authorName}
                            </div>
                            <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad] font-mono-tabular">
                              {rev.aspect} · {formattedDate}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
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
                              onClick={() => onDeleteReview(rev)}
                              aria-label="Xóa đánh giá"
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
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
