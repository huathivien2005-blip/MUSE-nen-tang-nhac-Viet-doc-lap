import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Headphones,
  KeyRound,
  Link2,
  MessageSquare,
  Music2,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Star,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AdminInvite,
  AdminOverviewData,
  AdminUserSummary,
  PlatformReview,
  Track,
  TrackMetrics,
  TrackReview,
} from '../types/music';

interface AdminPortalProps {
  currentUserUid: string;
  isRootAdmin: boolean;
  adminGrantedBy?: string;
  overview: AdminOverviewData | null;
  loading: boolean;
  allTracks: Track[];
  trackMetrics: Record<string, TrackMetrics>;
  trackReviews: TrackReview[];
  platformReviews: PlatformReview[];
  onRefresh: () => Promise<void>;
  onToggleShareAdmin: (targetUser: AdminUserSummary, grant: boolean) => Promise<void>;
  onCreateInvite: () => Promise<AdminInvite>;
  onDeleteReview: (kind: 'track' | 'platform', review: TrackReview | PlatformReview) => Promise<void>;
  onOpenTrackDetail: (track: Track) => void;
  onSwitchToUserView: () => void;
  onNotify: (msg: string) => void;
}

type AdminTab = 'users' | 'feedback' | 'tracks';
type FeedbackKindFilter = 'all' | 'platform' | 'track';

export const AdminPortal: React.FC<AdminPortalProps> = ({
  currentUserUid,
  isRootAdmin,
  adminGrantedBy,
  overview,
  loading,
  allTracks,
  trackMetrics,
  trackReviews,
  platformReviews,
  onRefresh,
  onToggleShareAdmin,
  onCreateInvite,
  onDeleteReview,
  onOpenTrackDetail,
  onSwitchToUserView,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [userSearch, setUserSearch] = useState('');
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackKindFilter>('all');
  const [trackScope, setTrackScope] = useState<'community' | 'all'>('community');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const stats = overview?.stats || {
    totalRealUsers: 0,
    totalListeners: 0,
    totalArtists: 0,
    totalAdmins: 0,
    totalRealPlays: 0,
    totalRealViews: 0,
    totalTrackReviews: trackReviews.length,
    totalPlatformReviews: platformReviews.length,
    totalFeedback: trackReviews.length + platformReviews.length,
    totalCommunityTracks: allTracks.filter((t) => t.isCommunityUpload).length,
  };

  const filteredUsers = useMemo(() => {
    const list = overview?.users || [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [overview?.users, userSearch]);

  const rankedTracks = useMemo(() => {
    const base =
      trackScope === 'community' ? allTracks.filter((t) => t.isCommunityUpload) : allTracks;
    return base
      .map((t) => {
        const m = trackMetrics[t.id];
        const realPlays = m ? m.realPlays : t.isCommunityUpload ? t.plays || 0 : 0;
        const realViews = m ? m.realViews : t.views || 0;
        return { track: t, realPlays, realViews };
      })
      .sort((a, b) => b.realPlays + b.realViews - (a.realPlays + a.realViews));
  }, [allTracks, trackMetrics, trackScope]);

  const trackTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of allTracks) map.set(t.id, t.title);
    return map;
  }, [allTracks]);

  const handleCopyText = async (text: string, label: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(key);
      onNotify(label);
      setTimeout(() => setCopiedCode((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onNotify(text);
    }
  };

  return (
    <section className="space-y-8">
      {/* Admin Header Banner */}
      <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-gradient-to-br from-white via-[#fdf3f8] to-[#f5eeff] dark:from-[#1c1026] dark:via-[#22122e] dark:to-[#170f26] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#c21867] dark:text-[#f472b6]">
            <ShieldCheck className="w-4 h-4" />
            <span>
              Phiên bản quản trị nền tảng MUSE ·{' '}
              {isRootAdmin
                ? 'Quản trị viên gốc'
                : `Được chia sẻ quyền${adminGrantedBy ? ` bởi ${adminGrantedBy}` : ''}`}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1f1229] dark:text-white">
            Bảng điều khiển quản trị & thống kê thực tế
          </h1>
          <p className="text-xs sm:text-sm text-[#6e5579] dark:text-[#b79ec3] max-w-2xl">
            Theo dõi số lượng người dùng thật, lượt phản hồi từ cộng đồng, tổng lượt nghe thực tế và quản lý chia sẻ quyền quản trị nền tảng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => onRefresh()}
            className="px-4 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#231530] text-xs font-semibold text-[#1f1229] dark:text-white hover:border-[#d92672] inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Đang cập nhật...' : 'Làm mới số liệu'}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToUserView}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Về giao diện người dùng</span>
          </button>
        </div>
      </div>

      {/* 4 Key KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
            <span>Người dùng thật</span>
            <Users className="w-4 h-4 text-[#d92672]" />
          </div>
          <div className="text-3xl font-semibold font-mono-tabular text-[#1f1229] dark:text-white">
            {stats.totalRealUsers}
          </div>
          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
            {stats.totalListeners} người nghe · {stats.totalArtists} nghệ sĩ · {stats.totalAdmins} admin
          </div>
        </div>

        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
            <span>Lượt phản hồi</span>
            <MessageSquare className="w-4 h-4 text-[#9333ea]" />
          </div>
          <div className="text-3xl font-semibold font-mono-tabular text-[#1f1229] dark:text-white">
            {stats.totalFeedback}
          </div>
          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
            {stats.totalTrackReviews} bình luận bài · {stats.totalPlatformReviews} đánh giá nền tảng
          </div>
        </div>

        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
            <span>Tổng lượt nghe thực tế</span>
            <Headphones className="w-4 h-4 text-[#c21867]" />
          </div>
          <div className="text-3xl font-semibold font-mono-tabular text-[#1f1229] dark:text-white">
            {stats.totalRealPlays}
          </div>
          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
            Lượt phát thực tế ghi nhận trên toàn nền tảng
          </div>
        </div>

        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
            <span>Lượt xem & tác phẩm</span>
            <Eye className="w-4 h-4 text-[#7e22ce]" />
          </div>
          <div className="text-3xl font-semibold font-mono-tabular text-[#1f1229] dark:text-white">
            {stats.totalRealViews}
          </div>
          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
            {stats.totalCommunityTracks} bài hát do người dùng đăng tải
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-2xl bg-[#f6edf5] dark:bg-[#241631] w-fit">
        {(
          [
            ['users', `Người dùng & chia sẻ quyền (${stats.totalRealUsers})`],
            ['feedback', `Phản hồi cộng đồng (${stats.totalFeedback})`],
            ['tracks', `Lượt nghe & lượt xem bài hát`],
          ] as [AdminTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === key
                ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                : 'text-[#6e5579] dark:text-[#b79ec3]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Real Users & Admin Permission Sharing */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Real Users Directory */}
          <div className="lg:col-span-8 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#d92672]" />
                  <span>Danh sách tài khoản người dùng thật</span>
                </h2>
                <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                  Quản lý thành viên thật và chia sẻ quyền quản trị trực tiếp cho tài khoản tin cậy
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#8c7198] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm tên hoặc tài khoản..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-xs text-[#1f1229] dark:text-white focus:outline-none focus:border-[#d92672]"
                />
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#8c7198]">
                Chưa tìm thấy tài khoản nào phù hợp.
              </div>
            ) : (
              <div className="divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                {filteredUsers.map((u) => {
                  const isSelf = u.uid === currentUserUid;
                  const joinedDate = new Date(u.createdAt).toLocaleDateString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  });

                  return (
                    <div
                      key={u.uid}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0 ${
                            u.isAdmin
                              ? 'bg-gradient-to-br from-[#d92672] to-[#9333ea]'
                              : 'bg-[#8c7198]'
                          }`}
                        >
                          {u.displayName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#1f1229] dark:text-white truncate">
                              {u.displayName}
                            </span>
                            {u.isRootAdmin && (
                              <span className="px-2 py-0.5 rounded-md bg-[#fdf0f6] dark:bg-[#311635] text-[11px] font-semibold text-[#c21867] dark:text-[#f472b6]">
                                Quản trị gốc
                              </span>
                            )}
                            {u.isAdmin && !u.isRootAdmin && (
                              <span className="px-2 py-0.5 rounded-md bg-[#f5efff] dark:bg-[#2a173d] text-[11px] font-semibold text-[#7e22ce] dark:text-[#d8b4fe]">
                                Admin được chia sẻ
                              </span>
                            )}
                            {isSelf && (
                              <span className="text-[11px] text-[#8c7198]">(Bạn)</span>
                            )}
                          </div>
                          <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] font-mono-tabular truncate">
                            @{u.username} · {u.role === 'artist' ? 'Nghệ sĩ' : 'Người nghe'} ·{' '}
                            {u.authProvider === 'firebase-google' ? 'Google' : 'Tài khoản MUSE'} ·{' '}
                            {u.listenCount} lượt nghe · Tham gia {joinedDate}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {u.isRootAdmin ? (
                          <span className="text-xs text-[#8c7198] inline-flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#d92672]" />
                            <span>Cố định</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUid === u.uid || (isSelf && !isRootAdmin)}
                            onClick={async () => {
                              setBusyUid(u.uid);
                              try {
                                await onToggleShareAdmin(u, !u.isAdmin);
                                onNotify(
                                  !u.isAdmin
                                    ? `Đã chia sẻ quyền quản trị cho ${u.displayName}`
                                    : `Đã thu hồi quyền quản trị của ${u.displayName}`
                                );
                              } catch (err) {
                                onNotify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Không thể cập nhật quyền quản trị.'
                                );
                              } finally {
                                setBusyUid(null);
                              }
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                              u.isAdmin
                                ? 'border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                : 'border border-[#d92672] text-[#c21867] dark:text-[#f9a8d4] hover:bg-[#fdf0f6] dark:hover:bg-[#311635]'
                            }`}
                          >
                            {u.isAdmin ? (
                              <>
                                <ShieldOff className="w-3.5 h-3.5" />
                                <span>Thu hồi quyền</span>
                              </>
                            ) : (
                              <>
                                <Shield className="w-3.5 h-3.5" />
                                <span>Chia sẻ quyền admin</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Share Admin Invite Link / Code Card */}
          <div className="lg:col-span-4 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#9333ea]" />
                <span>Chia sẻ quyền qua mã mời</span>
              </h2>
              <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-1 leading-relaxed">
                Tạo mã hoặc liên kết dùng 1 lần để gửi cho cộng sự. Khi họ đăng nhập và mở liên kết (hoặc nhập mã), tài khoản sẽ được cấp quyền quản trị.
              </p>
            </div>

            <button
              type="button"
              disabled={creatingInvite}
              onClick={async () => {
                setCreatingInvite(true);
                try {
                  const inv = await onCreateInvite();
                  onNotify(`Đã tạo mã chia sẻ quyền: ${inv.code}`);
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Không thể tạo mã mời.');
                } finally {
                  setCreatingInvite(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{creatingInvite ? 'Đang tạo mã...' : 'Tạo liên kết chia sẻ quyền mới'}</span>
            </button>

            <div className="space-y-2.5 pt-2 border-t border-[#efe3f0] dark:border-[#2e1e3d]">
              <div className="text-xs font-semibold text-[#563f61] dark:text-[#cbb5d6]">
                Danh sách mã đã tạo ({overview?.invites.length || 0})
              </div>

              {!overview?.invites.length ? (
                <p className="text-xs text-[#8c7198] dark:text-[#a188ad]">
                  Chưa có mã chia sẻ quyền nào. Nhấn nút bên trên để tạo mã mới.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {overview.invites.map((inv) => {
                    const shareUrl = `${window.location.origin}/?adminInvite=${encodeURIComponent(inv.code)}`;
                    return (
                      <div
                        key={inv.code}
                        className="rounded-xl border border-[#efe3f0] dark:border-[#2e1e3d] bg-[#fdf9fc] dark:bg-[#1a1123] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono-tabular font-semibold text-[#1f1229] dark:text-white">
                            {inv.code}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              inv.isActive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[#8c7198]'
                            }`}
                          >
                            {inv.isActive ? 'Còn hiệu lực' : 'Đã sử dụng'}
                          </span>
                        </div>

                        {inv.isActive ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  shareUrl,
                                  `Đã sao chép liên kết chia sẻ quyền (${inv.code})`,
                                  `link-${inv.code}`
                                )
                              }
                              className="flex-1 py-1.5 px-2.5 rounded-lg border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#231530] text-[11px] font-medium text-[#1f1229] dark:text-white hover:border-[#d92672] inline-flex items-center justify-center gap-1"
                            >
                              {copiedCode === `link-${inv.code}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Link2 className="w-3 h-3 text-[#d92672]" />
                              )}
                              <span>Sao chép link</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  inv.code,
                                  `Đã sao chép mã ${inv.code}`,
                                  `code-${inv.code}`
                                )
                              }
                              className="py-1.5 px-2.5 rounded-lg border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#231530] text-[11px] font-medium text-[#563f61] dark:text-[#cbb5d6] hover:border-[#9333ea] inline-flex items-center gap-1"
                            >
                              {copiedCode === `code-${inv.code}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>Mã</span>
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#7a6085] dark:text-[#b79ec3]">
                            Đã kích hoạt bởi {inv.usedByName || inv.usedBy}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Feedback & Reviews */}
      {activeTab === 'feedback' && (
        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                Tổng hợp phản hồi từ người dùng ({stats.totalFeedback})
              </h2>
              <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                Bao gồm đánh giá về nền tảng MUSE và bình luận chi tiết trên từng ca khúc
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#f6edf5] dark:bg-[#241631]">
              {(
                [
                  ['all', `Tất cả (${stats.totalFeedback})`],
                  ['platform', `Nền tảng (${platformReviews.length})`],
                  ['track', `Bài hát (${trackReviews.length})`],
                ] as [FeedbackKindFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFeedbackFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    feedbackFilter === key
                      ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                      : 'text-[#6e5579] dark:text-[#b79ec3]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {stats.totalFeedback === 0 ? (
            <div className="py-10 text-center text-xs text-[#8c7198]">
              Chưa có lượt phản hồi hoặc bình luận nào từ người dùng.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(feedbackFilter === 'all' || feedbackFilter === 'platform') &&
                platformReviews.map((rev) => (
                  <div
                    key={`p-${rev.id}`}
                    className="rounded-xl border border-[#efe3f0] dark:border-[#2e1e3d] bg-[#fdf9fc] dark:bg-[#1a1123] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[#9333ea] dark:text-[#d8b4fe]">
                          Đánh giá nền tảng · {rev.aspect}
                        </span>
                        <div className="text-sm font-semibold text-[#1f1229] dark:text-white">
                          {rev.authorName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-0.5 text-xs font-mono-tabular font-semibold text-[#d92672]">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {rev.rating}/5
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteReview('platform', rev);
                            onNotify('Đã xóa phản hồi nền tảng');
                          }}
                          aria-label="Xóa phản hồi"
                          className="p-1 text-[#8c7198] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-[#3a2548] dark:text-[#e2d4ec]">
                      {rev.comment}
                    </p>
                  </div>
                ))}

              {(feedbackFilter === 'all' || feedbackFilter === 'track') &&
                trackReviews.map((rev) => (
                  <div
                    key={`t-${rev.id}`}
                    className="rounded-xl border border-[#efe3f0] dark:border-[#2e1e3d] bg-[#fdf9fc] dark:bg-[#1a1123] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-[#c21867] dark:text-[#f472b6] truncate block">
                          Bài hát · {trackTitleMap.get(rev.trackId) || rev.trackId}
                        </span>
                        <div className="text-sm font-semibold text-[#1f1229] dark:text-white">
                          {rev.authorName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-0.5 text-xs font-mono-tabular font-semibold text-[#d92672]">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {rev.rating}/5
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteReview('track', rev);
                            onNotify('Đã xóa bình luận bài hát');
                          }}
                          aria-label="Xóa bình luận"
                          className="p-1 text-[#8c7198] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-[#3a2548] dark:text-[#e2d4ec]">
                      {rev.comment}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Real Track Plays & Views */}
      {activeTab === 'tracks' && (
        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                <Music2 className="w-5 h-5 text-[#9333ea]" />
                <span>Thống kê lượt nghe & lượt xem thực tế theo tác phẩm</span>
              </h2>
              <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                Theo dõi hiệu suất phát nhạc và lượt mở trang chi tiết của từng bài hát trên hệ thống
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#f6edf5] dark:bg-[#241631]">
              <button
                type="button"
                onClick={() => setTrackScope('community')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  trackScope === 'community'
                    ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                    : 'text-[#6e5579] dark:text-[#b79ec3]'
                }`}
              >
                Bài người dùng tải lên ({stats.totalCommunityTracks})
              </button>
              <button
                type="button"
                onClick={() => setTrackScope('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  trackScope === 'all'
                    ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                    : 'text-[#6e5579] dark:text-[#b79ec3]'
                }`}
              >
                Toàn bộ kho nhạc ({allTracks.length})
              </button>
            </div>
          </div>

          {rankedTracks.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8c7198]">
              Chưa có bài hát nào do người dùng đăng tải.
            </div>
          ) : (
            <div className="divide-y divide-[#f3e9f4] dark:divide-[#261834]">
              {rankedTracks.slice(0, 30).map(({ track, realPlays, realViews }, idx) => (
                <div
                  key={track.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-6 text-right text-xs font-mono-tabular text-[#8c7198] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenTrackDetail(track)}
                        className="text-sm font-semibold text-[#1f1229] dark:text-white hover:text-[#c21867] truncate block text-left"
                      >
                        {track.title}
                      </button>
                      <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
                        {track.artist}
                        {track.uploaderName ? ` · Đăng bởi ${track.uploaderName}` : ''} · {track.genre}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono-tabular shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-[#9333ea] dark:text-[#d8b4fe] font-semibold">
                      <Headphones className="w-3.5 h-3.5" />
                      <span>{realPlays} lượt nghe</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#c21867] dark:text-[#f472b6] font-semibold">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{realViews} lượt xem</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
