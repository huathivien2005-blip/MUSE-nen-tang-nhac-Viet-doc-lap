import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Compass,
  Disc3,
  Heart,
  History,
  Home,
  KeyRound,
  ListMusic,
  LogIn,
  LogOut,
  Menu,
  Mic2,
  Moon,
  Music2,
  Play,
  Plus,
  Radio,
  Search,
  Share2,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CURATED_ARTISTS, GENRES, MOODS } from './data/catalog';
import { useAudioEngine } from './hooks/useAudioEngine';
import { useMuseSync } from './hooks/useMuseSync';
import { ContentType, NavSection, Playlist, Track } from './types/music';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CoverArtwork } from './components/CoverArtwork';
import { AuthModal } from './components/AuthModal';
import { ArtistStudioModal } from './components/ArtistStudioModal';
import { AiMoodDrawer } from './components/AiMoodDrawer';
import { PlaylistModal } from './components/PlaylistModal';
import { QueueDrawer } from './components/QueueDrawer';
import { TrackDetailDrawer } from './components/TrackDetailDrawer';
import { PlatformReviewsSection } from './components/PlatformReviewsSection';
import { PlayerBar } from './components/PlayerBar';
import { TrackRow } from './components/TrackRow';
import { AdminPortal } from './components/AdminPortal';

type BpmFilter = 'all' | 'slow' | 'mid' | 'fast';
type SortBy = 'trending' | 'newest' | 'bpm' | 'title';

function MuseAppContent() {
  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const sync = useMuseSync();
  const audio = useAudioEngine({
    allTracks: sync.allTracks,
    playbackRate: sync.playbackRate,
    eqPreset: sync.eqPreset,
    repeatMode: sync.repeatMode,
    shuffle: sync.shuffle,
    autoRadio: sync.autoRadio,
    onSleepTimerExpired: () => showToast('Đã dừng phát nhạc theo hẹn giờ'),
    onTrackPlayed: (track) => {
      void sync.recordListeningHistory(track);
      void sync.recordTrackHit(track.id, 'play');
    },
    onPlaybackError: (msg) => showToast(msg),
  });

  // Theme state (Light romantic ivory-rose default, Dark twilight plum toggle)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('muse_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('muse_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('muse_theme', 'light');
    }
  }, [darkMode]);

  // Navigation & Deep-view States
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>('all');
  const [moodFilter, setMoodFilter] = useState<string>('all');
  const [bpmFilter, setBpmFilter] = useState<BpmFilter>('all');
  const [contentFilter, setContentFilter] = useState<'all' | ContentType>('all');
  const [communityOnlyFilter, setCommunityOnlyFilter] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortBy>('trending');

  // Modals & Drawers
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [studioModalOpen, setStudioModalOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<Track | null>(null);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);
  const [detailTrack, setDetailTrack] = useState<Track | null>(null);

  // Profile Editor States
  const [profileName, setProfileName] = useState('');
  const [profileBio, setProfileBio] = useState('');
  const [profileRole, setProfileRole] = useState<'listener' | 'artist'>('listener');
  const [savingProfile, setSavingProfile] = useState(false);

  const [followDetailWithPlayer, setFollowDetailWithPlayer] = useState(false);
  const [pendingAdminInvite, setPendingAdminInvite] = useState<string | null>(null);
  const [inviteInputOpen, setInviteInputOpen] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [redeemingInvite, setRedeemingInvite] = useState(false);

  const openTrackDetail = (track: Track) => {
    setDetailTrack(track);
    void sync.recordTrackHit(track.id, 'view');
  };

  const activeDetailTrack = useMemo(
    () =>
      detailTrack
        ? sync.allTracks.find((t) => t.id === detailTrack.id) || detailTrack
        : null,
    [detailTrack, sync.allTracks]
  );

  useEffect(() => {
    if (sync.user) {
      setProfileName(sync.user.displayName);
      setProfileBio(sync.user.bio);
      setProfileRole(sync.user.role);
    }
  }, [sync.user]);

  useEffect(() => {
    if (detailTrack && followDetailWithPlayer && audio.currentTrack) {
      if (detailTrack.id !== audio.currentTrack.id) {
        openTrackDetail(audio.currentTrack);
      }
    }
  }, [audio.currentTrack, detailTrack, followDetailWithPlayer]);

  // Handle shareable URL parameters on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedTrackId = params.get('track');
    const sharedPlaylistId = params.get('playlist');
    const adminInviteCode = params.get('adminInvite');

    if (adminInviteCode && !pendingAdminInvite) {
      setPendingAdminInvite(adminInviteCode.trim().toUpperCase());
      if (!sync.user && sync.authReady) {
        setAuthModalOpen(true);
        showToast('Đăng nhập để kích hoạt quyền quản trị được chia sẻ');
      }
    }

    if (sharedTrackId) {
      const found = sync.allTracks.find((t) => t.id === sharedTrackId);
      if (found) {
        openTrackDetail(found);
      }
    } else if (sharedPlaylistId) {
      const foundPl = sync.allPlaylists.find((p) => p.id === sharedPlaylistId);
      if (foundPl) {
        setSelectedPlaylistId(foundPl.id);
        setActiveNav('playlists');
      }
    }
  }, [sync.allTracks.length, sync.allPlaylists.length, sync.authReady]);

  // Redeem pending admin invite once user is authenticated
  useEffect(() => {
    if (!pendingAdminInvite || !sync.user) return;
    const code = pendingAdminInvite;
    setPendingAdminInvite(null);

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (sync.user.isAdmin) {
      setActiveNav('admin');
      showToast('Tài khoản của bạn đã có quyền quản trị nền tảng');
      return;
    }

    void (async () => {
      try {
        await sync.redeemAdminInvite(code);
        setActiveNav('admin');
        showToast('Đã kích hoạt quyền quản trị MUSE thành công');
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Không thể kích hoạt mã quản trị');
      }
    })();
  }, [pendingAdminInvite, sync.user]);

  // Load admin overview when switching into admin portal
  useEffect(() => {
    if (activeNav === 'admin') {
      if (sync.user?.isAdmin) {
        void sync.fetchAdminOverview();
      } else if (sync.authReady) {
        setActiveNav('home');
      }
    }
  }, [activeNav, sync.user?.isAdmin, sync.authReady]);

  const handleShareTrack = async (track: Track) => {
    const url = `${window.location.origin}/?track=${encodeURIComponent(track.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Đã sao chép liên kết chia sẻ "${track.title}"`);
    } catch {
      showToast(`Liên kết chia sẻ: ?track=${track.id}`);
    }
  };

  const handleSharePlaylist = async (playlist: Playlist) => {
    const url = `${window.location.origin}/?playlist=${encodeURIComponent(playlist.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Đã sao chép liên kết playlist "${playlist.title}"`);
    } catch {
      showToast(`Liên kết playlist: ?playlist=${playlist.id}`);
    }
  };

  const handleOpenUpload = () => {
    if (!sync.user) {
      setAuthModalOpen(true);
      showToast('Vui lòng đăng nhập để đăng tải bài hát lên MUSE.');
      return;
    }
    setEditingTrack(null);
    setStudioModalOpen(true);
  };

  const handleEditTrack = (track: Track) => {
    setEditingTrack(track);
    setStudioModalOpen(true);
  };

  const handleOpenPlaylistPicker = (track: Track | null) => {
    setPlaylistTargetTrack(track);
    setPlaylistModalOpen(true);
  };

  const handleAddToQueue = (track: Track) => {
    audio.addToQueue(track);
    showToast(`Đã thêm "${track.title}" vào hàng chờ`);
  };

  const handleCycleRepeat = () => {
    sync.setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  // Filtered Tracks for Discover / Search
  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sync.allTracks.filter((t) => {
      if (communityOnlyFilter && !t.isCommunityUpload) return false;
      if (contentFilter !== 'all' && t.contentType !== contentFilter) return false;
      if (genreFilter !== 'all' && t.genre !== genreFilter) return false;
      if (moodFilter !== 'all' && t.mood !== moodFilter) return false;
      if (bpmFilter === 'slow' && t.bpm >= 85) return false;
      if (bpmFilter === 'mid' && (t.bpm < 85 || t.bpm > 110)) return false;
      if (bpmFilter === 'fast' && t.bpm <= 110) return false;

      if (q) {
        const hay = `${t.title} ${t.artist} ${t.genre} ${t.mood} ${t.album} ${t.lyrics}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') {
        return (b.createdAt || b.releaseDate).localeCompare(a.createdAt || a.releaseDate);
      }
      if (sortBy === 'bpm') return a.bpm - b.bpm;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'vi');
      return (b.plays || 0) - (a.plays || 0);
    });
  }, [
    sync.allTracks,
    searchQuery,
    communityOnlyFilter,
    contentFilter,
    genreFilter,
    moodFilter,
    bpmFilter,
    sortBy,
  ]);

  const communityArtists = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; genres: string[]; trackCount: number; coverSeed: string }
    >();
    for (const t of sync.communityTracks) {
      const existing = map.get(t.artistId);
      if (existing) {
        existing.trackCount += 1;
        if (!existing.genres.includes(t.genre)) existing.genres.push(t.genre);
      } else {
        map.set(t.artistId, {
          id: t.artistId,
          name: t.artist,
          genres: [t.genre],
          trackCount: 1,
          coverSeed: t.coverSeed || t.artistId,
        });
      }
    }
    return Array.from(map.values());
  }, [sync.communityTracks]);

  const trendingTracks = useMemo(
    () =>
      sync.allTracks
        .filter((t) => t.contentType === 'music' && t.isTrending)
        .slice(0, 10),
    [sync.allTracks]
  );

  const newReleaseTracks = useMemo(
    () =>
      sync.allTracks
        .filter((t) => t.contentType === 'music' && (t.isNewRelease || t.isCommunityUpload))
        .sort((a, b) => {
          if (Boolean(a.isCommunityUpload) !== Boolean(b.isCommunityUpload)) {
            return a.isCommunityUpload ? -1 : 1;
          }
          return (b.createdAt || b.releaseDate).localeCompare(a.createdAt || a.releaseDate);
        })
        .slice(0, 10),
    [sync.allTracks]
  );

  const podcastTracks = useMemo(
    () => sync.allTracks.filter((t) => t.contentType === 'podcast'),
    [sync.allTracks]
  );

  const audiobookTracks = useMemo(
    () => sync.allTracks.filter((t) => t.contentType === 'audiobook'),
    [sync.allTracks]
  );

  const myUploadedTracks = useMemo(
    () => (sync.user ? sync.allTracks.filter((t) => sync.isOwnedTrack(t)) : []),
    [sync.allTracks, sync.user, sync.isOwnedTrack]
  );

  const favoriteTracks = useMemo(
    () =>
      sync.favoriteIds
        .map((id) => sync.allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [sync.favoriteIds, sync.allTracks]
  );

  const historyItems = useMemo(
    () =>
      sync.listeningHistory
        .map((entry) => {
          const track = sync.allTracks.find((t) => t.id === entry.trackId);
          if (!track) return null;
          return { entry, track };
        })
        .filter(
          (item): item is { entry: (typeof sync.listeningHistory)[number]; track: Track } =>
            Boolean(item)
        ),
    [sync.listeningHistory, sync.allTracks]
  );

  const formatHistoryTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  };

  const selectedPlaylist = useMemo(
    () => sync.allPlaylists.find((p) => p.id === selectedPlaylistId) || null,
    [sync.allPlaylists, selectedPlaylistId]
  );

  const selectedArtist = useMemo(() => {
    if (!selectedArtistId) return null;
    const curated = CURATED_ARTISTS.find((a) => a.id === selectedArtistId);
    if (curated) return curated;
    const matchedTrack = sync.allTracks.find((t) => t.artistId === selectedArtistId);
    if (!matchedTrack) return null;
    return {
      id: matchedTrack.artistId,
      name: matchedTrack.artist,
      origin: 'Việt Nam',
      universityOrScene: 'Nghệ sĩ cộng đồng MUSE',
      bio: 'Nghệ sĩ độc lập phát hành tác phẩm công khai trực tiếp trên nền tảng MUSE.',
      genres: [matchedTrack.genre],
      followers: 120,
      coverSeed: matchedTrack.artistId,
      featuredQuote: 'Âm nhạc độc lập bắt đầu từ sự chân thành.',
    };
  }, [selectedArtistId, sync.allTracks]);

  const navigateTo = (section: NavSection) => {
    setActiveNav(section);
    if (section !== 'playlists') setSelectedPlaylistId(null);
    if (section !== 'artists') setSelectedArtistId(null);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openArtist = (artistId: string) => {
    setSelectedArtistId(artistId);
    setActiveNav('artists');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPlaylist = (playlistId: string) => {
    setSelectedPlaylistId(playlistId);
    setActiveNav('playlists');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Trang chủ', icon: <Home className="w-4 h-4" /> },
    { id: 'discover', label: 'Khám phá', icon: <Compass className="w-4 h-4" /> },
    { id: 'playlists', label: 'Playlist', icon: <ListMusic className="w-4 h-4" /> },
    { id: 'artists', label: 'Nghệ sĩ', icon: <Users className="w-4 h-4" /> },
    { id: 'podcasts', label: 'Podcast & sách', icon: <Mic2 className="w-4 h-4" /> },
    { id: 'studio', label: 'Studio & hồ sơ', icon: <UploadCloud className="w-4 h-4" /> },
    ...(sync.user?.isAdmin
      ? [{ id: 'admin' as NavSection, label: 'Quản trị nền tảng', icon: <ShieldCheck className="w-4 h-4" /> }]
      : []),
  ];

  const heroTrack = trendingTracks[0] || sync.allTracks[0];

  return (
    <div className="min-h-screen bg-[#fdf8fb] dark:bg-[#110a16] text-[#1f1229] dark:text-[#f9eff7] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-[#eadceb] dark:border-[#2a1a38] bg-white/80 dark:bg-[#150d1c] sticky top-0 h-screen pb-24">
        <div className="px-6 py-5 border-b border-[#efe3f0] dark:border-[#2a1a38]">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-left block"
          >
            <span className="font-display text-2xl font-bold tracking-tight bg-gradient-to-r from-[#d92672] to-[#9333ea] bg-clip-text text-transparent">
              MUSE
            </span>
            <span className="block text-[11px] text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
              Nền tảng nhạc Việt độc lập
            </span>
          </button>
        </div>

        <nav className="p-4 space-y-1 flex-1 overflow-y-auto" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#d92672]/12 to-[#9333ea]/12 text-[#c21867] dark:text-[#f472b6]'
                    : 'text-[#563f61] dark:text-[#cbb5d6] hover:bg-[#f7eef6] dark:hover:bg-[#221530]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-5 mt-4 border-t border-[#efe3f0] dark:border-[#2a1a38] space-y-2">
            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>AI gợi ý tâm trạng</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenPlaylistPicker(null)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#362346] text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] hover:border-[#d92672] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tạo playlist mới</span>
            </button>
          </div>

          <div className="pt-4">
            <div className="px-3.5 text-xs font-semibold text-[#8c7198] dark:text-[#a188ad] mb-2">
              Playlist tâm trạng
            </div>
            <div className="space-y-0.5">
              {sync.allPlaylists.slice(0, 7).map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => openPlaylist(pl.id)}
                  className={`w-full text-left px-3.5 py-1.5 rounded-lg text-xs truncate transition-colors ${
                    selectedPlaylistId === pl.id && activeNav === 'playlists'
                      ? 'text-[#c21867] dark:text-[#f472b6] font-semibold'
                      : 'text-[#6e5579] dark:text-[#b79ec3] hover:text-[#1f1229] dark:hover:text-white'
                  }`}
                >
                  {pl.title}
                </button>
              ))}
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col pb-24">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-[#fdf8fb]/90 dark:bg-[#110a16]/90 backdrop-blur-md border-b border-[#eadceb] dark:border-[#2a1a38]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4 sm:gap-8">
            {/* Mobile Brand + Menu Trigger */}
            <div className="flex items-center gap-3 lg:hidden shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Mở menu"
                className="p-2 rounded-lg text-[#563f61] dark:text-[#cbb5d6] hover:bg-[#f7eef6] dark:hover:bg-[#221530]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="font-display text-xl font-bold bg-gradient-to-r from-[#d92672] to-[#9333ea] bg-clip-text text-transparent whitespace-nowrap"
              >
                MUSE
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8c7198] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeNav !== 'discover' && e.target.value.trim()) {
                    setActiveNav('discover');
                  }
                }}
                placeholder="Tìm bài hát, nghệ sĩ, thể loại, tâm trạng..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#362346] bg-white dark:bg-[#1a1022] text-sm text-[#1f1229] dark:text-white placeholder:text-[#9c82a8] focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                aria-label={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                title={darkMode ? 'Giao diện sáng lãng mạn' : 'Giao diện tối'}
                className="p-2 rounded-xl border border-[#e3d2e6] dark:border-[#362346] bg-white dark:bg-[#1a1022] text-[#563f61] dark:text-[#cbb5d6] hover:border-[#d92672] transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleOpenUpload}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d92672]/40 text-[#c21867] dark:text-[#f9a8d4] text-xs font-semibold hover:bg-[#fdf0f6] dark:hover:bg-[#311635] transition-colors whitespace-nowrap shrink-0"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Đăng nhạc</span>
              </button>

              {sync.user?.isAdmin && (
                <button
                  type="button"
                  onClick={() => navigateTo(activeNav === 'admin' ? 'home' : 'admin')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeNav === 'admin'
                      ? 'border-[#d92672] bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f9a8d4]'
                      : 'border-[#9333ea]/40 text-[#7e22ce] dark:text-[#d8b4fe] hover:bg-[#f7eefc] dark:hover:bg-[#2a173b]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">
                    {activeNav === 'admin' ? 'Về giao diện người dùng' : 'Phiên bản admin'}
                  </span>
                </button>
              )}

              {sync.user ? (
                <button
                  type="button"
                  onClick={() => navigateTo('studio')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                >
                  <span className="max-w-[110px] truncate">{sync.user.displayName}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Đăng nhập</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Slide-out Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[82vw] h-full bg-white dark:bg-[#160e1f] p-5 flex flex-col justify-between z-10 border-r border-[#eadceb] dark:border-[#322040]">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-display text-2xl font-bold bg-gradient-to-r from-[#d92672] to-[#9333ea] bg-clip-text text-transparent">
                    MUSE
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Đóng menu"
                    className="p-2 text-[#7a6085]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {navItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        activeNav === item.id
                          ? 'bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f472b6]'
                          : 'text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </nav>
                <div className="pt-3 border-t border-[#efe3f0] dark:border-[#2a1a38] space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAiDrawerOpen(true);
                    }}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>AI gợi ý tâm trạng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleOpenUpload();
                    }}
                    className="w-full py-2.5 px-3.5 rounded-xl border border-[#d92672] text-[#c21867] dark:text-[#f9a8d4] text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Đăng tải nhạc mới</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 space-y-10">
          {/* ==================== HOME PAGE ==================== */}
          {activeNav === 'home' && (
            <>
              {/* Hero Split */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-gradient-to-br from-white via-[#fdf3f8] to-[#f6efff] dark:from-[#1d1128] dark:via-[#23132e] dark:to-[#181028] p-7 sm:p-9 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6]">
                      MUSE · Nhạc Việt độc lập · Indie · Underground · Sinh viên
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.15] text-[#1f1229] dark:text-white text-balance">
                      Giai điệu mộc mạc cho những tâm hồn trẻ đang yêu và mơ
                    </h1>
                    <p className="text-sm sm:text-base text-[#5e476a] dark:text-[#cab5d6] max-w-xl leading-relaxed">
                      Lắng nghe hơn 50 ca khúc indie Việt tuyển chọn, podcast phòng thu ký túc xá, sách nói lãng mạn và không gian phát hành tự do dành riêng cho nghệ sĩ độc lập.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-7">
                    <button
                      type="button"
                      onClick={() => audio.playCollection(trendingTracks, 0)}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-sm font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Radio className="w-4 h-4" />
                      <span>Nghe radio indie Việt</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAiDrawerOpen(true)}
                      className="px-5 py-3 rounded-xl border border-[#dfcae3] dark:border-[#422b57] bg-white/80 dark:bg-[#231530] text-sm font-medium text-[#1f1229] dark:text-white hover:border-[#d92672] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4 text-[#d92672]" />
                      <span>AI gợi ý theo tâm trạng</span>
                    </button>
                  </div>
                </div>

                {/* Spotlight Featured Card */}
                {heroTrack && (
                  <div className="lg:col-span-5 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between text-xs text-[#7a6085] dark:text-[#b79ec3]">
                      <span className="font-semibold text-[#9333ea] dark:text-[#d8b4fe]">
                        Tiêu điểm hôm nay
                      </span>
                      <span className="font-mono-tabular">
                        {heroTrack.genre} · {heroTrack.bpm} BPM
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => audio.playTrack(heroTrack)}
                        className="relative w-28 h-28 rounded-2xl overflow-hidden shrink-0 group border border-[#eadceb] dark:border-[#362346]"
                      >
                        <CoverArtwork
                          src={heroTrack.coverUrl}
                          seed={heroTrack.coverSeed || heroTrack.id}
                          title={heroTrack.title}
                        />
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Play className="w-7 h-7 text-white fill-current" />
                        </div>
                      </button>

                      <div className="min-w-0 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => openTrackDetail(heroTrack)}
                          className="font-display text-xl font-semibold text-[#1f1229] dark:text-white hover:underline text-left block truncate max-w-full"
                        >
                          {heroTrack.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => openArtist(heroTrack.artistId)}
                          className="text-sm text-[#c21867] dark:text-[#f472b6] font-medium hover:underline block text-left"
                        >
                          {heroTrack.artist}
                        </button>
                        <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] line-clamp-2 leading-relaxed">
                          {heroTrack.lyrics.split('\n')[0]}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#efe3f0] dark:border-[#2e1e3d]">
                      <button
                        type="button"
                        onClick={() => audio.playTrack(heroTrack)}
                        className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] inline-flex items-center gap-1.5 hover:underline"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>
                          {audio.currentTrack?.id === heroTrack.id && audio.isPlaying
                            ? 'Đang phát'
                            : 'Phát ngay'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openTrackDetail(heroTrack)}
                        className="text-xs text-[#7a6085] dark:text-[#b79ec3] hover:text-[#1f1229] dark:hover:text-white"
                      >
                        Xem lời bài hát
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Curated Mood Playlists */}
              <section className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-white">
                      Playlist theo tâm trạng & sắc thái
                    </h2>
                    <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                      6 tuyển tập đặc sắc từ mưa Sài Gòn đến sân ký túc xá
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('playlists')}
                    className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline whitespace-nowrap shrink-0"
                  >
                    Xem tất cả
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sync.allPlaylists.slice(0, 6).map((pl) => (
                    <div
                      key={pl.id}
                      className="group rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-4 hover:border-[#d92672]/60 transition-colors flex gap-4 items-center"
                    >
                      <button
                        type="button"
                        onClick={() => openPlaylist(pl.id)}
                        className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346]"
                      >
                        <CoverArtwork
                          src={pl.coverUrl}
                          seed={pl.coverSeed}
                          title={pl.title}
                        />
                      </button>
                      <div className="min-w-0 flex-1 space-y-1">
                        <button
                          type="button"
                          onClick={() => openPlaylist(pl.id)}
                          className="text-sm font-semibold text-[#1f1229] dark:text-white hover:text-[#c21867] dark:hover:text-[#f472b6] text-left block truncate w-full"
                        >
                          {pl.title}
                        </button>
                        <div className="text-xs text-[#8c7198] dark:text-[#b79ec3] truncate">
                          {pl.mood} · {pl.trackIds.length} bài
                        </div>
                        <p className="text-xs text-[#6e5579] dark:text-[#a188ad] line-clamp-2 leading-relaxed">
                          {pl.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Public Community Uploads Showcase (Visible to Everyone) */}
              {sync.communityTracks.length > 0 && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-white">
                        Sáng tác cộng đồng mới đăng tải ({sync.communityTracks.length})
                      </h2>
                      <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                        Các ca khúc, podcast và sách nói công khai do thành viên MUSE phát hành
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => audio.playCollection(sync.communityTracks, 0)}
                        className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                      >
                        Phát tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCommunityOnlyFilter(true);
                          setSortBy('newest');
                          navigateTo('discover');
                        }}
                        className="text-xs font-semibold text-[#7e22ce] dark:text-[#d8b4fe] hover:underline"
                      >
                        Xem tất cả →
                      </button>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-2 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                    {sync.communityTracks.slice(0, 8).map((t, idx) => (
                      <TrackRow
                        key={t.id}
                        track={t}
                        index={idx}
                        isActive={audio.currentTrack?.id === t.id}
                        isPlaying={audio.isPlaying}
                        isFavorite={sync.favoriteIds.includes(t.id)}
                        canEdit={sync.isOwnedTrack(t)}
                        onPlay={audio.playTrack}
                        onToggleFavorite={sync.toggleFavorite}
                        onAddToQueue={handleAddToQueue}
                        onOpenPlaylistPicker={handleOpenPlaylistPicker}
                        onShare={handleShareTrack}
                        onSelectArtist={openArtist}
                        onOpenDetail={openTrackDetail}
                        onEdit={handleEditTrack}
                        onDelete={sync.deleteCommunityTrack}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Trending & New Releases Two-Column Split */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                      Thịnh hành tuần này
                    </h2>
                    <button
                      type="button"
                      onClick={() => audio.playCollection(trendingTracks, 0)}
                      className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                    >
                      Phát danh sách
                    </button>
                  </div>
                  <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-2 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                    {trendingTracks.slice(0, 6).map((t, idx) => (
                      <TrackRow
                        key={t.id}
                        track={t}
                        index={idx}
                        isActive={audio.currentTrack?.id === t.id}
                        isPlaying={audio.isPlaying}
                        isFavorite={sync.favoriteIds.includes(t.id)}
                        canEdit={sync.isOwnedTrack(t)}
                        onPlay={audio.playTrack}
                        onToggleFavorite={sync.toggleFavorite}
                        onAddToQueue={handleAddToQueue}
                        onOpenPlaylistPicker={handleOpenPlaylistPicker}
                        onShare={handleShareTrack}
                        onSelectArtist={openArtist}
                        onOpenDetail={openTrackDetail}
                        onEdit={handleEditTrack}
                        onDelete={sync.deleteCommunityTrack}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                      Mới phát hành & cộng đồng
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigateTo('discover')}
                      className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                    >
                      Khám phá 60+ bài
                    </button>
                  </div>
                  <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-2 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                    {newReleaseTracks.slice(0, 6).map((t, idx) => (
                      <TrackRow
                        key={t.id}
                        track={t}
                        index={idx}
                        isActive={audio.currentTrack?.id === t.id}
                        isPlaying={audio.isPlaying}
                        isFavorite={sync.favoriteIds.includes(t.id)}
                        canEdit={sync.isOwnedTrack(t)}
                        onPlay={audio.playTrack}
                        onToggleFavorite={sync.toggleFavorite}
                        onAddToQueue={handleAddToQueue}
                        onOpenPlaylistPicker={handleOpenPlaylistPicker}
                        onShare={handleShareTrack}
                        onSelectArtist={openArtist}
                        onOpenDetail={openTrackDetail}
                        onEdit={handleEditTrack}
                        onDelete={sync.deleteCommunityTrack}
                      />
                    ))}
                  </div>
                </div>
              </section>

              {/* Recent Listening History Strip on Home */}
              {historyItems.length > 0 && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                      <History className="w-5 h-5 text-[#9333ea]" />
                      <span>Nghe gần đây</span>
                    </h2>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigateTo('studio')}
                        className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                      >
                        Xem lịch sử đầy đủ ({historyItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await sync.clearListeningHistory();
                          showToast('Đã xóa lịch sử nghe nhạc');
                        }}
                        className="text-xs text-[#7a6085] hover:text-[#c21867] inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa lịch sử</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {historyItems.slice(0, 6).map(({ entry, track }) => {
                      const active = audio.currentTrack?.id === track.id;
                      return (
                        <div
                          key={`${entry.trackId}-${entry.playedAt}`}
                          className={`rounded-2xl border p-3.5 flex items-center gap-3.5 transition-colors bg-white dark:bg-[#191022] ${
                            active
                              ? 'border-[#d92672]'
                              : 'border-[#eadceb] dark:border-[#322040] hover:border-[#d92672]/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => audio.playTrack(track)}
                            aria-label={`Phát lại ${track.title}`}
                            className="relative w-14 h-14 rounded-xl overflow-hidden shrink-0 group border border-[#eadceb] dark:border-[#362346]"
                          >
                            <CoverArtwork
                              src={track.coverUrl}
                              seed={track.coverSeed || track.id}
                              title={track.title}
                            />
                            <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-5 h-5 text-white fill-current" />
                            </div>
                          </button>

                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => openTrackDetail(track)}
                              className="text-sm font-semibold text-[#1f1229] dark:text-white hover:text-[#c21867] truncate block w-full text-left"
                            >
                              {track.title}
                            </button>
                            <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
                              {track.artist}
                            </div>
                            <div className="text-[11px] text-[#8c7198] dark:text-[#a188ad] font-mono-tabular mt-0.5 flex items-center gap-1.5">
                              <Clock className="w-3 h-3" />
                              <span>
                                {formatHistoryTime(entry.playedAt)} · {entry.playCount} lượt
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Community Platform Reviews */}
              <PlatformReviewsSection
                reviews={sync.platformReviews}
                currentUserId={sync.user?.uid || null}
                onAddReview={async (rating, aspect, comment) => {
                  await sync.addPlatformReview(rating, aspect, comment);
                  showToast('Cảm ơn bạn đã gửi đánh giá nền tảng MUSE');
                }}
                onDeleteReview={async (review) => {
                  await sync.deletePlatformReview(review);
                  showToast('Đã xóa đánh giá');
                }}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            </>
          )}

          {/* ==================== DISCOVER PAGE ==================== */}
          {activeNav === 'discover' && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                    Khám phá kho nhạc MUSE
                  </h1>
                  <p className="text-sm text-[#7a6085] dark:text-[#b79ec3] mt-1">
                    {filteredTracks.length} tác phẩm khả dụng · Lọc theo thể loại, tâm trạng và nhịp độ BPM
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortBy)}
                    aria-label="Sắp xếp danh sách"
                    className="px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#362346] bg-white dark:bg-[#191022] text-xs font-medium text-[#1f1229] dark:text-white"
                  >
                    <option value="trending">Thịnh hành nhất</option>
                    <option value="newest">Mới phát hành</option>
                    <option value="bpm">Nhịp độ BPM tăng dần</option>
                    <option value="title">Tên bài hát A–Z</option>
                  </select>

                  <button
                    type="button"
                    disabled={filteredTracks.length === 0}
                    onClick={() => audio.playCollection(filteredTracks, 0)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Phát tất cả</span>
                  </button>
                </div>
              </div>

              {/* Filter Workspace */}
              <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 space-y-4">
                {/* Content Type, Community Toggle & BPM Row */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#f6edf5] dark:bg-[#241631]">
                      {(
                        [
                          ['all', 'Tất cả'],
                          ['music', 'Bài hát'],
                          ['podcast', 'Podcast'],
                          ['audiobook', 'Sách nói'],
                        ] as ['all' | ContentType, string][]
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setContentFilter(val)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            contentFilter === val
                              ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                              : 'text-[#6e5579] dark:text-[#b79ec3]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCommunityOnlyFilter((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        communityOnlyFilter
                          ? 'border-[#d92672] bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white'
                          : 'border-[#e3d2e6] dark:border-[#362346] bg-[#fdf8fb] dark:bg-[#1e1229] text-[#7e22ce] dark:text-[#d8b4fe] hover:border-[#d92672]'
                      }`}
                    >
                      Nhạc cộng đồng ({sync.communityTracks.length})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#f6edf5] dark:bg-[#241631]">
                    {(
                      [
                        ['all', 'Mọi BPM'],
                        ['slow', 'Chậm (<85 BPM)'],
                        ['mid', 'Vừa (85–110 BPM)'],
                        ['fast', 'Sôi động (>110 BPM)'],
                      ] as [BpmFilter, string][]
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setBpmFilter(val)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          bpmFilter === val
                            ? 'bg-white dark:bg-[#352147] text-[#7e22ce] dark:text-[#d8b4fe]'
                            : 'text-[#6e5579] dark:text-[#b79ec3]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Genre Buttons */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
                    Thể loại
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGenreFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        genreFilter === 'all'
                          ? 'bg-[#d92672] text-white'
                          : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      Tất cả thể loại
                    </button>
                    {GENRES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGenreFilter(g)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          genreFilter === g
                            ? 'bg-[#d92672] text-white'
                            : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mood Buttons */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#7a6085] dark:text-[#b79ec3]">
                    Tâm trạng
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMoodFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        moodFilter === 'all'
                          ? 'bg-[#9333ea] text-white'
                          : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                      }`}
                    >
                      Tất cả tâm trạng
                    </button>
                    {MOODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMoodFilter(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          moodFilter === m
                            ? 'bg-[#9333ea] text-white'
                            : 'bg-[#f6edf5] dark:bg-[#241631] text-[#563f61] dark:text-[#cbb5d6]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Community Highlight Strip in Discover (ensures new uploads aren't buried under trending catalog) */}
              {sync.communityTracks.length > 0 && !communityOnlyFilter && !searchQuery.trim() && (
                <div className="rounded-2xl border border-[#e3c8e6] dark:border-[#3d2352] bg-gradient-to-r from-[#fdf2f8] to-[#f5efff] dark:from-[#21122b] dark:to-[#1a1026] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#c21867] dark:text-[#f9a8d4]">
                      Mới đăng tải từ cộng đồng ({sync.communityTracks.length} tác phẩm công khai)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCommunityOnlyFilter(true);
                        setSortBy('newest');
                      }}
                      className="text-xs font-semibold text-[#7e22ce] dark:text-[#d8b4fe] hover:underline"
                    >
                      Lọc chỉ nhạc cộng đồng
                    </button>
                  </div>
                  <div className="divide-y divide-[#efdcf1] dark:divide-[#2e1c3f] bg-white/85 dark:bg-[#191022]/85 rounded-xl px-2">
                    {sync.communityTracks.slice(0, 4).map((t, idx) => (
                      <TrackRow
                        key={`comm-hl-${t.id}`}
                        track={t}
                        index={idx}
                        isActive={audio.currentTrack?.id === t.id}
                        isPlaying={audio.isPlaying}
                        isFavorite={sync.favoriteIds.includes(t.id)}
                        canEdit={sync.isOwnedTrack(t)}
                        onPlay={audio.playTrack}
                        onToggleFavorite={sync.toggleFavorite}
                        onAddToQueue={handleAddToQueue}
                        onOpenPlaylistPicker={handleOpenPlaylistPicker}
                        onShare={handleShareTrack}
                        onSelectArtist={openArtist}
                        onOpenDetail={openTrackDetail}
                        onEdit={handleEditTrack}
                        onDelete={sync.deleteCommunityTrack}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Results List */}
              {filteredTracks.length === 0 ? (
                <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-12 text-center space-y-3">
                  <p className="text-sm font-medium text-[#1f1229] dark:text-white">
                    Không tìm thấy bài hát phù hợp với bộ lọc hiện tại.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCommunityOnlyFilter(false);
                      setGenreFilter('all');
                      setMoodFilter('all');
                      setBpmFilter('all');
                      setContentFilter('all');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#d92672] text-white text-xs font-semibold"
                  >
                    Đặt lại bộ lọc
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-3 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                  {filteredTracks.map((t, idx) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={idx}
                      isActive={audio.currentTrack?.id === t.id}
                      isPlaying={audio.isPlaying}
                      isFavorite={sync.favoriteIds.includes(t.id)}
                      canEdit={sync.isOwnedTrack(t)}
                      onPlay={audio.playTrack}
                      onToggleFavorite={sync.toggleFavorite}
                      onAddToQueue={handleAddToQueue}
                      onOpenPlaylistPicker={handleOpenPlaylistPicker}
                      onShare={handleShareTrack}
                      onSelectArtist={openArtist}
                      onOpenDetail={openTrackDetail}
                      onEdit={handleEditTrack}
                      onDelete={sync.deleteCommunityTrack}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ==================== PLAYLISTS PAGE ==================== */}
          {activeNav === 'playlists' && (
            <section className="space-y-8">
              {selectedPlaylist ? (
                (() => {
                  const plTracks = selectedPlaylist.trackIds
                    .map((id) => sync.allTracks.find((t) => t.id === id))
                    .filter((t): t is Track => Boolean(t));

                  return (
                    <div className="space-y-6">
                      <button
                        type="button"
                        onClick={() => setSelectedPlaylistId(null)}
                        className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                      >
                        ← Quay lại tất cả playlist
                      </button>

                      <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
                        <div className="w-40 h-40 rounded-2xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346]">
                          <CoverArtwork
                            src={selectedPlaylist.coverUrl}
                            seed={selectedPlaylist.coverSeed}
                            title={selectedPlaylist.title}
                          />
                        </div>
                        <div className="space-y-3 min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#9333ea] dark:text-[#d8b4fe]">
                            {selectedPlaylist.isCurated ? 'Tuyển tập MUSE' : 'Playlist cá nhân'} ·{' '}
                            {selectedPlaylist.mood}
                          </div>
                          <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                            {selectedPlaylist.title}
                          </h1>
                          <p className="text-sm text-[#6e5579] dark:text-[#b79ec3] max-w-2xl leading-relaxed">
                            {selectedPlaylist.description || 'Danh sách phát được tạo riêng trên MUSE.'}
                          </p>
                          <div className="text-xs text-[#8c7198] dark:text-[#a188ad]">
                            Biên tập bởi {selectedPlaylist.ownerName || 'MUSE'} · {plTracks.length} tác phẩm
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-2">
                            <button
                              type="button"
                              disabled={plTracks.length === 0}
                              onClick={() => audio.playCollection(plTracks, 0)}
                              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Phát tất cả</span>
                            </button>
                            <button
                              type="button"
                              disabled={plTracks.length === 0}
                              onClick={() => {
                                const shuffled = [...plTracks].sort(() => Math.random() - 0.5);
                                audio.playCollection(shuffled, 0);
                              }}
                              className="px-4 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#1f1229] dark:text-white hover:border-[#d92672] inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Shuffle className="w-3.5 h-3.5" />
                              <span>Phát ngẫu nhiên</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSharePlaylist(selectedPlaylist)}
                              className="px-4 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#1f1229] dark:text-white hover:border-[#d92672] inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>Chia sẻ playlist</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {plTracks.length === 0 ? (
                        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-10 text-center text-sm text-[#7a6085]">
                          Playlist này chưa có bài hát nào. Hãy nhấn nút &ldquo;+&rdquo; trên bất kỳ bài hát nào để thêm vào.
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-3 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                          {plTracks.map((t, idx) => (
                            <TrackRow
                              key={t.id}
                              track={t}
                              index={idx}
                              isActive={audio.currentTrack?.id === t.id}
                              isPlaying={audio.isPlaying}
                              isFavorite={sync.favoriteIds.includes(t.id)}
                              canEdit={sync.isOwnedTrack(t)}
                              onPlay={audio.playTrack}
                              onToggleFavorite={sync.toggleFavorite}
                              onAddToQueue={handleAddToQueue}
                              onOpenPlaylistPicker={handleOpenPlaylistPicker}
                              onShare={handleShareTrack}
                              onSelectArtist={openArtist}
                              onOpenDetail={openTrackDetail}
                              onEdit={handleEditTrack}
                              onDelete={sync.deleteCommunityTrack}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                        Playlist & tuyển tập tâm trạng
                      </h1>
                      <p className="text-sm text-[#7a6085] dark:text-[#b79ec3] mt-1">
                        Khám phá 6 playlist chọn lọc theo cảm xúc hoặc tự tạo danh sách phát của riêng bạn
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlaylistPicker(null)}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo playlist mới</span>
                    </button>
                  </div>

                  {sync.userPlaylists.length > 0 && (
                    <div className="space-y-4">
                      <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                        Playlist của bạn
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {sync.userPlaylists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => setSelectedPlaylistId(pl.id)}
                            className="text-left rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-4 hover:border-[#d92672] transition-colors flex gap-4 items-center"
                          >
                            <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0">
                              <CoverArtwork seed={pl.coverSeed} title={pl.title} />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="text-sm font-semibold text-[#1f1229] dark:text-white truncate">
                                {pl.title}
                              </div>
                              <div className="text-xs text-[#c21867] dark:text-[#f472b6]">
                                {pl.mood} · {pl.trackIds.length} bài hát
                              </div>
                              <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] line-clamp-2">
                                {pl.description || 'Danh sách phát cá nhân'}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-4">
                    <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                      Tuyển tập chính thức từ MUSE
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {sync.allPlaylists
                        .filter((p) => p.isCurated)
                        .map((pl) => (
                          <div
                            key={pl.id}
                            className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] overflow-hidden hover:border-[#d92672]/60 transition-colors flex flex-col"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedPlaylistId(pl.id)}
                              className="aspect-[4/3] w-full overflow-hidden relative group"
                            >
                              <CoverArtwork seed={pl.coverSeed} title={pl.title} />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-4 text-left">
                                <div>
                                  <div className="text-xs text-rose-200 font-medium">
                                    {pl.mood}
                                  </div>
                                  <div className="font-display text-lg font-semibold text-white">
                                    {pl.title}
                                  </div>
                                </div>
                              </div>
                            </button>
                            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                              <p className="text-xs text-[#6e5579] dark:text-[#b79ec3] leading-relaxed">
                                {pl.description}
                              </p>
                              <div className="flex items-center justify-between pt-2 border-t border-[#f3e9f4] dark:border-[#2a1a38]">
                                <span className="text-xs font-mono-tabular text-[#8c7198]">
                                  {pl.trackIds.length} bài hát
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedPlaylistId(pl.id)}
                                  className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                                >
                                  Mở playlist
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* ==================== ARTISTS PAGE ==================== */}
          {activeNav === 'artists' && (
            <section className="space-y-8">
              {selectedArtist ? (
                (() => {
                  const artistTracks = sync.allTracks.filter(
                    (t) =>
                      t.artistId === selectedArtist.id ||
                      t.artist.toLowerCase().includes(selectedArtist.name.toLowerCase())
                  );
                  const isFollowed = sync.user?.followedArtistIds.includes(selectedArtist.id);

                  return (
                    <div className="space-y-6">
                      <button
                        type="button"
                        onClick={() => setSelectedArtistId(null)}
                        className="text-xs font-semibold text-[#c21867] dark:text-[#f472b6] hover:underline"
                      >
                        ← Tất cả nghệ sĩ độc lập
                      </button>

                      <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 sm:p-8 flex flex-col md:flex-row gap-6 items-start">
                        <div className="w-36 h-36 rounded-2xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346]">
                          <CoverArtwork
                            seed={selectedArtist.coverSeed}
                            title={selectedArtist.name}
                          />
                        </div>
                        <div className="space-y-3 min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#9333ea] dark:text-[#d8b4fe]">
                            {selectedArtist.origin} · {selectedArtist.universityOrScene}
                          </div>
                          <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                            {selectedArtist.name}
                          </h1>
                          <p className="text-sm text-[#5e476a] dark:text-[#cab5d6] max-w-2xl leading-relaxed">
                            {selectedArtist.bio}
                          </p>
                          <p className="text-xs italic text-[#8c7198] dark:text-[#a188ad]">
                            &ldquo;{selectedArtist.featuredQuote}&rdquo;
                          </p>
                          <div className="flex flex-wrap items-center gap-3 pt-2">
                            <button
                              type="button"
                              disabled={artistTracks.length === 0}
                              onClick={() => audio.playCollection(artistTracks, 0)}
                              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Nghe nhạc của {selectedArtist.name}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (!sync.user) {
                                  setAuthModalOpen(true);
                                  return;
                                }
                                sync.toggleFollowArtist(selectedArtist.id);
                              }}
                              className={`px-4 py-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                                isFollowed
                                  ? 'border-[#d92672] bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f9a8d4]'
                                  : 'border-[#e3d2e6] dark:border-[#3a254b] text-[#1f1229] dark:text-white'
                              }`}
                            >
                              {isFollowed ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Đang theo dõi</span>
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>
                                    Theo dõi ·{' '}
                                    {selectedArtist.followers.toLocaleString('vi-VN')}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                          Danh sách tác phẩm ({artistTracks.length})
                        </h2>
                        <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-3 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                          {artistTracks.map((t, idx) => (
                            <TrackRow
                              key={t.id}
                              track={t}
                              index={idx}
                              isActive={audio.currentTrack?.id === t.id}
                              isPlaying={audio.isPlaying}
                              isFavorite={sync.favoriteIds.includes(t.id)}
                              canEdit={sync.isOwnedTrack(t)}
                              onPlay={audio.playTrack}
                              onToggleFavorite={sync.toggleFavorite}
                              onAddToQueue={handleAddToQueue}
                              onOpenPlaylistPicker={handleOpenPlaylistPicker}
                              onShare={handleShareTrack}
                              onOpenDetail={openTrackDetail}
                              onEdit={handleEditTrack}
                              onDelete={sync.deleteCommunityTrack}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <>
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                      Nghệ sĩ indie & cộng đồng sinh viên
                    </h1>
                    <p className="text-sm text-[#7a6085] dark:text-[#b79ec3] mt-1">
                      Những giọng ca, producer và ban nhạc độc lập đang định hình làn sóng âm nhạc Việt mới
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {CURATED_ARTISTS.map((artist) => (
                      <button
                        key={artist.id}
                        type="button"
                        onClick={() => setSelectedArtistId(artist.id)}
                        className="text-left rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 hover:border-[#d92672]/70 transition-colors space-y-4"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346]">
                            <CoverArtwork seed={artist.coverSeed} title={artist.name} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-lg font-semibold text-[#1f1229] dark:text-white truncate">
                              {artist.name}
                            </div>
                            <div className="text-xs text-[#c21867] dark:text-[#f472b6] truncate">
                              {artist.origin} · {artist.genres.join(' / ')}
                            </div>
                            <div className="text-xs font-mono-tabular text-[#8c7198] mt-0.5">
                              {artist.followers.toLocaleString('vi-VN')} người theo dõi
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-[#6e5579] dark:text-[#b79ec3] line-clamp-2 leading-relaxed">
                          {artist.bio}
                        </p>
                      </button>
                    ))}
                  </div>

                  {communityArtists.length > 0 && (
                    <div className="space-y-4 pt-2">
                      <div>
                        <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                          Nghệ sĩ cộng đồng mới đăng nhạc ({communityArtists.length})
                        </h2>
                        <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                          Các thành viên đã phát hành sáng tác công khai trên MUSE
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {communityArtists.map((artist) => (
                          <button
                            key={artist.id}
                            type="button"
                            onClick={() => setSelectedArtistId(artist.id)}
                            className="text-left rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-5 hover:border-[#d92672]/70 transition-colors flex items-center gap-4"
                          >
                            <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-[#eadceb] dark:border-[#362346]">
                              <CoverArtwork seed={artist.coverSeed} title={artist.name} />
                            </div>
                            <div className="min-w-0">
                              <div className="font-display text-base font-semibold text-[#1f1229] dark:text-white truncate">
                                {artist.name}
                              </div>
                              <div className="text-xs text-[#9333ea] dark:text-[#d8b4fe] truncate">
                                {artist.genres.join(' / ')}
                              </div>
                              <div className="text-xs font-mono-tabular text-[#8c7198] mt-0.5">
                                {artist.trackCount} tác phẩm công khai
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ==================== PODCASTS & AUDIOBOOKS PAGE ==================== */}
          {activeNav === 'podcasts' && (
            <section className="space-y-8">
              <div>
                  <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                    Podcast & sách nói độc lập
                  </h1>
                  <p className="text-sm text-[#7a6085] dark:text-[#b79ec3] mt-1">
                    Trò chuyện hậu trường phòng thu, radio đêm ký túc xá và văn học trẻ · Hỗ trợ chỉnh tốc độ 0.75x – 1.5x trong thanh phát nhạc
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Mic2 className="w-5 h-5 text-[#d92672]" />
                    <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                      Podcast âm nhạc & đời sống sinh viên ({podcastTracks.length})
                  </h2>
                </div>
                <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-3 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                  {podcastTracks.map((t, idx) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={idx}
                      isActive={audio.currentTrack?.id === t.id}
                      isPlaying={audio.isPlaying}
                      isFavorite={sync.favoriteIds.includes(t.id)}
                      canEdit={sync.isOwnedTrack(t)}
                      onPlay={audio.playTrack}
                      onToggleFavorite={sync.toggleFavorite}
                      onAddToQueue={handleAddToQueue}
                      onOpenPlaylistPicker={handleOpenPlaylistPicker}
                      onShare={handleShareTrack}
                      onSelectArtist={openArtist}
                      onOpenDetail={openTrackDetail}
                      onEdit={handleEditTrack}
                      onDelete={sync.deleteCommunityTrack}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#9333ea]" />
                  <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                    Sách nói & tản văn lãng mạn ({audiobookTracks.length})
                  </h2>
                </div>
                <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-3 divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                  {audiobookTracks.map((t, idx) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={idx}
                      isActive={audio.currentTrack?.id === t.id}
                      isPlaying={audio.isPlaying}
                      isFavorite={sync.favoriteIds.includes(t.id)}
                      canEdit={sync.isOwnedTrack(t)}
                      onPlay={audio.playTrack}
                      onToggleFavorite={sync.toggleFavorite}
                      onAddToQueue={handleAddToQueue}
                      onOpenPlaylistPicker={handleOpenPlaylistPicker}
                      onShare={handleShareTrack}
                      onSelectArtist={openArtist}
                      onOpenDetail={openTrackDetail}
                      onEdit={handleEditTrack}
                      onDelete={sync.deleteCommunityTrack}
                    />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ==================== STUDIO & PROFILE PAGE ==================== */}
          {activeNav === 'studio' && (
            <section className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#1f1229] dark:text-white">
                    Studio nghệ sĩ & hồ sơ cá nhân
                  </h1>
                  <p className="text-sm text-[#7a6085] dark:text-[#b79ec3] mt-1">
                    Đăng tải ca khúc công khai, chỉnh sửa thông tin sau khi phát hành và đồng bộ thư viện cá nhân
                  </p>
                </div>

                {sync.user && (
                  <button
                    type="button"
                    onClick={handleOpenUpload}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95 inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Đăng tải bài hát mới</span>
                  </button>
                )}
              </div>

              {!sync.user ? (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-10 text-center space-y-4">
                    <Disc3 className="w-10 h-10 text-[#d92672] mx-auto" />
                    <h2 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-white">
                      Đăng nhập để mở khóa studio & đồng bộ đa thiết bị
                    </h2>
                    <p className="text-sm text-[#6e5579] dark:text-[#b79ec3] max-w-lg mx-auto leading-relaxed">
                      Chỉ cần tạo một tên tài khoản và mật khẩu đơn giản (hoặc đăng nhập nhanh bằng Google), bạn có thể lưu mật khẩu, đồng bộ bài hát yêu thích, lịch sử nghe nhạc và tự đăng tải nhạc công khai lên MUSE.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-sm font-semibold hover:opacity-95"
                    >
                      Đăng nhập hoặc tạo tài khoản
                    </button>
                  </div>

                  {/* Guest Local Listening History */}
                  <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                          <History className="w-5 h-5 text-[#9333ea]" />
                          <span>Lịch sử nghe nhạc trên thiết bị này ({historyItems.length})</span>
                        </h2>
                        <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                          Đăng nhập để đồng bộ lịch sử nghe nhạc cá nhân trên mọi thiết bị của bạn
                        </p>
                      </div>
                      {historyItems.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await sync.clearListeningHistory();
                            showToast('Đã xóa lịch sử nghe nhạc');
                          }}
                          className="px-3 py-1.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#7a6085] hover:text-[#c21867] inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa lịch sử</span>
                        </button>
                      )}
                    </div>

                    {historyItems.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#8c7198]">
                        Bạn chưa nghe tác phẩm nào. Hãy nhấn phát một ca khúc để bắt đầu lưu lịch sử nghe nhạc!
                      </div>
                    ) : (
                      <div className="divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                        {historyItems.map(({ entry, track }, idx) => (
                          <div key={`${entry.trackId}-${entry.playedAt}`} className="py-1">
                            <TrackRow
                              track={track}
                              index={idx}
                              isActive={audio.currentTrack?.id === track.id}
                              isPlaying={audio.isPlaying}
                              isFavorite={sync.favoriteIds.includes(track.id)}
                              canEdit={false}
                              onPlay={audio.playTrack}
                              onToggleFavorite={sync.toggleFavorite}
                              onAddToQueue={handleAddToQueue}
                              onOpenPlaylistPicker={handleOpenPlaylistPicker}
                              onShare={handleShareTrack}
                              onSelectArtist={openArtist}
                              onOpenDetail={openTrackDetail}
                            />
                            <div className="pl-12 pb-1 text-[11px] text-[#8c7198] dark:text-[#a188ad] font-mono-tabular">
                              Nghe gần nhất: {formatHistoryTime(entry.playedAt)} · {entry.playCount} lượt nghe
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Profile Editor Card */}
                  <div className="lg:col-span-5 rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white">
                        Hồ sơ của bạn
                      </h2>
                      <button
                        type="button"
                        onClick={sync.logout}
                        className="text-xs font-medium text-[#c21867] hover:underline inline-flex items-center gap-1"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>

                    <div className="text-xs text-[#7a6085] dark:text-[#b79ec3]">
                      Tài khoản: <span className="font-mono-tabular">@{sync.user.username}</span> ·{' '}
                      {sync.user.authProvider === 'firebase-google'
                        ? 'Đồng bộ Cloud Firestore'
                        : 'Đồng bộ máy chủ MUSE'}
                    </div>

                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1">
                          Tên hiển thị / nghệ danh
                        </label>
                        <input
                          type="text"
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1">
                          Vai trò
                        </label>
                        <select
                          value={profileRole}
                          onChange={(e) => setProfileRole(e.target.value as 'listener' | 'artist')}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white"
                        >
                          <option value="listener">Người nghe nhạc</option>
                          <option value="artist">Nghệ sĩ độc lập</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1">
                          Giới thiệu ngắn
                        </label>
                        <textarea
                          rows={3}
                          value={profileBio}
                          onChange={(e) => setProfileBio(e.target.value)}
                          placeholder="Chia sẻ gu âm nhạc hoặc câu chuyện sáng tác của bạn..."
                          className="w-full px-3.5 py-2 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={savingProfile}
                        onClick={async () => {
                          setSavingProfile(true);
                          await sync.updateProfile({
                            displayName: profileName,
                            bio: profileBio,
                            role: profileRole,
                          });
                          setSavingProfile(false);
                          showToast('Đã cập nhật hồ sơ cá nhân');
                        }}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold hover:opacity-95"
                      >
                        {savingProfile ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
                      </button>
                    </div>

                    {sync.user.isAdmin ? (
                      <div className="pt-3 border-t border-[#efe3f0] dark:border-[#2a1a38]">
                        <button
                          type="button"
                          onClick={() => navigateTo('admin')}
                          className="w-full py-2.5 px-3.5 rounded-xl border border-[#9333ea]/50 bg-[#f8effe] dark:bg-[#241336] text-[#7e22ce] dark:text-[#d8b4fe] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-95"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>Mở trang quản trị nền tảng</span>
                        </button>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-[#efe3f0] dark:border-[#2a1a38]">
                        <button
                          type="button"
                          onClick={() => setInviteInputOpen((v) => !v)}
                          className="text-xs font-medium text-[#7a6085] dark:text-[#b79ec3] hover:text-[#c21867] inline-flex items-center gap-1.5"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Nhập mã chia sẻ quyền quản trị</span>
                        </button>

                        {inviteInputOpen && (
                          <div className="mt-2.5 flex gap-2">
                            <input
                              type="text"
                              value={inviteCodeInput}
                              onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                              placeholder="MUSE-ADM-..."
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-xs font-mono text-[#1f1229] dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={redeemingInvite || !inviteCodeInput.trim()}
                              onClick={async () => {
                                setRedeemingInvite(true);
                                try {
                                  await sync.redeemAdminInvite(inviteCodeInput.trim());
                                  setInviteCodeInput('');
                                  setInviteInputOpen(false);
                                  setActiveNav('admin');
                                  showToast('Đã kích hoạt quyền quản trị nền tảng');
                                } catch (err: unknown) {
                                  showToast(
                                    err instanceof Error ? err.message : 'Mã mời không hợp lệ'
                                  );
                                } finally {
                                  setRedeemingInvite(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                            >
                              {redeemingInvite ? 'Đang xử lý...' : 'Kích hoạt'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Uploaded Tracks & Favorites */}
                  <div className="lg:col-span-7 space-y-6">
                    <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                            <Music2 className="w-5 h-5 text-[#9333ea]" />
                            <span>Tác phẩm công khai của bạn ({myUploadedTracks.length})</span>
                          </h2>
                          <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                            Bạn có thể chỉnh sửa tên, lời, ảnh bìa, BPM hoặc file nhạc bất cứ lúc nào ngay cả khi đã đăng
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenUpload}
                          className="px-3.5 py-2 rounded-xl border border-[#d92672] text-[#c21867] dark:text-[#f9a8d4] text-xs font-semibold hover:bg-[#fdf0f6] dark:hover:bg-[#311635] whitespace-nowrap shrink-0"
                        >
                          + Đăng mới
                        </button>
                      </div>

                      {myUploadedTracks.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[#8c7198]">
                          Bạn chưa đăng tải ca khúc nào. Hãy nhấn &ldquo;+ Đăng mới&rdquo; để chia sẻ sáng tác của bạn ở chế độ công khai!
                        </div>
                      ) : (
                        <div className="divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                          {myUploadedTracks.map((t, idx) => (
                            <div key={t.id} className="py-1">
                              <TrackRow
                                track={t}
                                index={idx}
                                isActive={audio.currentTrack?.id === t.id}
                                isPlaying={audio.isPlaying}
                                isFavorite={sync.favoriteIds.includes(t.id)}
                                canEdit={true}
                                onPlay={audio.playTrack}
                                onToggleFavorite={sync.toggleFavorite}
                                onAddToQueue={handleAddToQueue}
                                onOpenPlaylistPicker={handleOpenPlaylistPicker}
                                onShare={handleShareTrack}
                                onOpenDetail={openTrackDetail}
                                onEdit={handleEditTrack}
                                onDelete={sync.deleteCommunityTrack}
                              />
                              <div className="pl-12 pb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span
                                  className={
                                    t.storageSource === 'firestore'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                      : 'text-[#8c7198] dark:text-[#b79ec3]'
                                  }
                                >
                                  {t.storageSource === 'firestore'
                                    ? 'Đã lưu vĩnh viễn trên Cloud Firestore'
                                    : 'Đã lưu bền vững trên máy chủ & thiết bị'}
                                </span>
                                {t.storageSource !== 'firestore' &&
                                  sync.user?.authProvider === 'firebase-google' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await sync.syncTrackToCloud(t);
                                          showToast(`Đã lưu "${t.title}" lên Cloud Firestore`);
                                        } catch (err) {
                                          showToast(
                                            err instanceof Error
                                              ? err.message
                                              : 'Không thể đồng bộ lên Cloud Firestore'
                                          );
                                        }
                                      }}
                                      className="text-[#c21867] dark:text-[#f9a8d4] font-semibold hover:underline"
                                    >
                                      Lưu lên Cloud Firestore
                                    </button>
                                  )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-4">
                      <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                        <Heart className="w-5 h-5 text-[#d92672]" />
                        <span>Bài hát yêu thích ({favoriteTracks.length})</span>
                      </h2>

                      {favoriteTracks.length === 0 ? (
                        <div className="py-6 text-center text-xs text-[#8c7198]">
                          Chưa có bài hát yêu thích nào. Nhấn biểu tượng trái tim trên bất kỳ ca khúc nào để lưu lại!
                        </div>
                      ) : (
                        <div className="divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                          {favoriteTracks.map((t, idx) => (
                            <TrackRow
                              key={t.id}
                              track={t}
                              index={idx}
                              isActive={audio.currentTrack?.id === t.id}
                              isPlaying={audio.isPlaying}
                              isFavorite={true}
                              canEdit={sync.isOwnedTrack(t)}
                              onPlay={audio.playTrack}
                              onToggleFavorite={sync.toggleFavorite}
                              onAddToQueue={handleAddToQueue}
                              onOpenPlaylistPicker={handleOpenPlaylistPicker}
                              onShare={handleShareTrack}
                              onSelectArtist={openArtist}
                              onOpenDetail={openTrackDetail}
                              onEdit={handleEditTrack}
                              onDelete={sync.deleteCommunityTrack}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Personal Listening History Card */}
                    <div className="rounded-2xl border border-[#eadceb] dark:border-[#322040] bg-white dark:bg-[#191022] p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-white flex items-center gap-2">
                            <History className="w-5 h-5 text-[#9333ea]" />
                            <span>Lịch sử nghe nhạc cá nhân ({historyItems.length})</span>
                          </h2>
                          <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
                            Tự động lưu và đồng bộ các ca khúc bạn đã nghe trên mọi thiết bị
                          </p>
                        </div>

                        {historyItems.length > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await sync.clearListeningHistory();
                              showToast('Đã xóa lịch sử nghe nhạc cá nhân');
                            }}
                            className="px-3 py-1.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] text-xs font-medium text-[#7a6085] hover:text-[#c21867] inline-flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa lịch sử</span>
                          </button>
                        )}
                      </div>

                      {historyItems.length === 0 ? (
                        <div className="py-6 text-center text-xs text-[#8c7198]">
                          Lịch sử nghe nhạc đang trống. Hãy phát bất kỳ bài hát, podcast hoặc sách nói nào để ghi nhận!
                        </div>
                      ) : (
                        <div className="divide-y divide-[#f3e9f4] dark:divide-[#261834]">
                          {historyItems.map(({ entry, track }, idx) => (
                            <div key={`${entry.trackId}-${entry.playedAt}`} className="py-1">
                              <TrackRow
                                track={track}
                                index={idx}
                                isActive={audio.currentTrack?.id === track.id}
                                isPlaying={audio.isPlaying}
                                isFavorite={sync.favoriteIds.includes(track.id)}
                                canEdit={sync.isOwnedTrack(track)}
                                onPlay={audio.playTrack}
                                onToggleFavorite={sync.toggleFavorite}
                                onAddToQueue={handleAddToQueue}
                                onOpenPlaylistPicker={handleOpenPlaylistPicker}
                                onShare={handleShareTrack}
                                onSelectArtist={openArtist}
                                onOpenDetail={openTrackDetail}
                                onEdit={handleEditTrack}
                                onDelete={sync.deleteCommunityTrack}
                              />
                              <div className="pl-12 pb-1 text-[11px] text-[#8c7198] dark:text-[#a188ad] font-mono-tabular">
                                Nghe gần nhất: {formatHistoryTime(entry.playedAt)} · {entry.playCount} lượt nghe
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Platform Reviews Section in Studio as well */}
              <PlatformReviewsSection
                reviews={sync.platformReviews}
                currentUserId={sync.user?.uid || null}
                onAddReview={async (rating, aspect, comment) => {
                  await sync.addPlatformReview(rating, aspect, comment);
                  showToast('Cảm ơn bạn đã gửi đánh giá nền tảng MUSE');
                }}
                onDeleteReview={async (review) => {
                  await sync.deletePlatformReview(review);
                  showToast('Đã xóa đánh giá');
                }}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            </section>
          )}

          {/* ==================== ADMIN PLATFORM PORTAL ==================== */}
          {activeNav === 'admin' && sync.user?.isAdmin && (
            <AdminPortal
              currentUserUid={sync.user.uid}
              isRootAdmin={Boolean(sync.user.isRootAdmin)}
              adminGrantedBy={sync.user.adminGrantedBy}
              overview={sync.adminOverview}
              loading={sync.adminLoading}
              allTracks={sync.allTracks}
              trackMetrics={sync.trackMetrics}
              trackReviews={sync.trackReviews}
              platformReviews={sync.platformReviews}
              onRefresh={sync.fetchAdminOverview}
              onToggleShareAdmin={async (targetUser, grant) => {
                await sync.toggleShareAdmin(targetUser, grant);
                showToast(
                  grant
                    ? `Đã chia sẻ quyền quản trị cho ${targetUser.displayName}`
                    : `Đã thu hồi quyền quản trị của ${targetUser.displayName}`
                );
              }}
              onCreateInvite={sync.createAdminInvite}
              onDeleteReview={async (kind, review) => {
                await sync.adminDeleteReview(kind, review);
                showToast('Đã xóa phản hồi');
              }}
              onOpenTrackDetail={openTrackDetail}
              onSwitchToUserView={() => navigateTo('home')}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {/* Persistent Audio Player Bar */}
      <PlayerBar
        currentTrack={audio.currentTrack}
        isPlaying={audio.isPlaying}
        currentTime={audio.currentTime}
        duration={audio.duration}
        volume={audio.volume}
        isMuted={audio.isMuted}
        shuffle={sync.shuffle}
        repeatMode={sync.repeatMode}
        autoRadio={sync.autoRadio}
        playbackRate={sync.playbackRate}
        eqPreset={sync.eqPreset}
        queueCount={audio.queue.length}
        isFavorite={
          audio.currentTrack ? sync.favoriteIds.includes(audio.currentTrack.id) : false
        }
        sleepTimerMode={audio.sleepTimerMode}
        sleepTimerRemaining={audio.sleepTimerRemaining}
        onSetSleepTimerMinutes={(mins) => {
          audio.setSleepTimerMinutes(mins);
          showToast(mins ? `Đã hẹn giờ tắt nhạc sau ${mins} phút` : 'Đã tắt hẹn giờ');
        }}
        onSetSleepTimerEndOfTrack={() => {
          audio.setSleepTimerEndOfTrack();
          showToast('Sẽ dừng phát khi kết thúc bài hiện tại');
        }}
        onTogglePlay={audio.togglePlay}
        onNext={audio.playNext}
        onPrev={audio.playPrev}
        onSeek={audio.seek}
        onVolumeChange={(v) => {
          audio.setIsMuted(false);
          audio.setVolume(v);
        }}
        onToggleMute={() => audio.setIsMuted(!audio.isMuted)}
        onToggleShuffle={() => sync.setShuffle(!sync.shuffle)}
        onCycleRepeat={handleCycleRepeat}
        onToggleAutoRadio={() => sync.setAutoRadio(!sync.autoRadio)}
        onChangePlaybackRate={(r) => sync.updateAudioPrefs(r, sync.eqPreset)}
        onChangeEqPreset={(eq) => sync.updateAudioPrefs(sync.playbackRate, eq)}
        onToggleFavorite={sync.toggleFavorite}
        onOpenQueue={() => setQueueDrawerOpen(true)}
        onOpenDetail={() => {
          if (audio.currentTrack) {
            setFollowDetailWithPlayer(true);
            openTrackDetail(audio.currentTrack);
          }
        }}
        onShareTrack={handleShareTrack}
        analyserRef={audio.analyserRef}
      />

      {/* Modals & Drawers */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        savedCredentials={sync.savedCredentials}
        onRemoveSavedCredential={sync.removeSavedCredential}
        onLocalLogin={sync.localLogin}
        onLocalRegister={sync.localRegister}
        onGoogleLogin={sync.googleLogin}
      />

      <ArtistStudioModal
        isOpen={studioModalOpen}
        onClose={() => {
          setStudioModalOpen(false);
          setEditingTrack(null);
        }}
        defaultArtistName={sync.user?.displayName || 'Nghệ sĩ MUSE'}
        editingTrack={editingTrack}
        authProvider={sync.user?.authProvider}
        onSwitchToGoogle={async () => {
          await sync.googleLogin();
          showToast('Đã kết nối Google · Tác phẩm mới sẽ đồng bộ công khai toàn cầu');
        }}
        onSaveTrack={async (payload, editingId) => {
          await sync.saveCommunityTrack(payload, editingId);
          showToast(
            editingId
              ? 'Đã cập nhật và lưu bài hát công khai'
              : 'Đã lưu và phát hành tác phẩm công khai lên nền tảng MUSE'
          );
        }}
      />

      <AiMoodDrawer
        isOpen={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        allTracks={sync.allTracks}
        onPlayTrack={audio.playTrack}
        onPlayQueue={(tracks) => {
          audio.playCollection(tracks, 0);
          setAiDrawerOpen(false);
        }}
        onSaveAsPlaylist={async (title, mood, trackIds) => {
          await sync.createPlaylist(
            title,
            'Được gợi ý bởi MUSE AI theo tâm trạng.',
            mood,
            trackIds
          );
          showToast(`Đã lưu playlist "${title}" (${trackIds.length} bài)`);
        }}
      />

      <PlaylistModal
        isOpen={playlistModalOpen}
        onClose={() => setPlaylistModalOpen(false)}
        targetTrack={playlistTargetTrack}
        userPlaylists={sync.userPlaylists}
        onCreatePlaylist={async (title, desc, mood, initialTrackId) => {
          await sync.createPlaylist(title, desc, mood, initialTrackId);
          showToast(`Đã tạo playlist "${title}"`);
        }}
        onToggleTrackInPlaylist={async (plId, trkId) => {
          await sync.toggleTrackInPlaylist(plId, trkId);
          showToast('Đã cập nhật danh sách phát');
        }}
      />

      <QueueDrawer
        isOpen={queueDrawerOpen}
        onClose={() => setQueueDrawerOpen(false)}
        currentTrack={audio.currentTrack}
        queue={audio.queue}
        autoRadio={sync.autoRadio}
        onToggleAutoRadio={() => sync.setAutoRadio(!sync.autoRadio)}
        onPlayTrack={audio.playTrack}
        onMoveQueueItem={audio.moveQueueItem}
        onRemoveQueueItem={audio.removeQueueItem}
        onClearQueue={audio.clearQueue}
      />

      <TrackDetailDrawer
        track={activeDetailTrack}
        isOpen={Boolean(activeDetailTrack)}
        onClose={() => {
          setDetailTrack(null);
          setFollowDetailWithPlayer(false);
        }}
        allTracks={sync.allTracks}
        currentTrack={audio.currentTrack}
        isPlaying={audio.isPlaying}
        currentTime={audio.currentTime}
        duration={audio.duration}
        sleepTimerMode={audio.sleepTimerMode}
        sleepTimerRemaining={audio.sleepTimerRemaining}
        isFavorite={activeDetailTrack ? sync.favoriteIds.includes(activeDetailTrack.id) : false}
        onPlayTrack={(t) => {
          setFollowDetailWithPlayer(true);
          audio.playTrack(t);
        }}
        onTogglePlay={audio.togglePlay}
        onNext={() => {
          setFollowDetailWithPlayer(true);
          audio.playNext();
        }}
        onPrev={() => {
          setFollowDetailWithPlayer(true);
          audio.playPrev();
        }}
        onSeek={audio.seek}
        onSetSleepTimerMinutes={(mins) => {
          audio.setSleepTimerMinutes(mins);
          showToast(mins ? `Đã hẹn giờ tắt nhạc sau ${mins} phút` : 'Đã tắt hẹn giờ');
        }}
        onSetSleepTimerEndOfTrack={() => {
          audio.setSleepTimerEndOfTrack();
          showToast('Sẽ dừng phát khi kết thúc bài hiện tại');
        }}
        onToggleFavorite={sync.toggleFavorite}
        onOpenPlaylistPicker={handleOpenPlaylistPicker}
        onShareTrack={handleShareTrack}
        onSelectArtist={openArtist}
        onSelectTrack={(t) => {
          setFollowDetailWithPlayer(t.id === audio.currentTrack?.id);
          openTrackDetail(t);
        }}
        currentUserId={sync.user?.uid || null}
        trackReviews={sync.trackReviews}
        onAddTrackReview={async (trackId, rating, comment) => {
          await sync.addTrackReview(trackId, rating, comment);
          showToast('Đã đăng bình luận & đánh giá bài hát');
        }}
        onDeleteTrackReview={async (review) => {
          await sync.deleteTrackReview(review);
          showToast('Đã xóa bình luận');
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#1f1229] dark:bg-white text-white dark:text-[#1f1229] text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MuseAppContent />
    </ErrorBoundary>
  );
}
