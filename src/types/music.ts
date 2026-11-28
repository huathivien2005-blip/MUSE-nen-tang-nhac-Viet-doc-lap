export type ContentType = 'music' | 'podcast' | 'audiobook';
export type SourceType = 'muse-stream' | 'mp3' | 'soundcloud' | 'youtube';
export type RepeatMode = 'off' | 'all' | 'one';
export type EQPreset = 'balanced' | 'acoustic' | 'bass' | 'lofi';

export type NavSection =
  | 'home'
  | 'discover'
  | 'playlists'
  | 'artists'
  | 'podcasts'
  | 'studio'
  | 'admin';

export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  author?: string;
  composer?: string;
  album: string;
  genre: string;
  mood: string;
  bpm: number;
  duration: number; // seconds
  lyrics: string;
  audioUrl: string;
  sourceType: SourceType;
  coverUrl?: string;
  coverSeed?: string;
  contentType: ContentType;
  releaseDate: string;
  plays: number;
  views?: number;
  isTrending?: boolean;
  isNewRelease?: boolean;
  isPublic: boolean;
  uploaderId?: string;
  uploaderName?: string;
  isCommunityUpload?: boolean;
  storageSource?: 'firestore' | 'server' | 'catalog';
  createdAt?: string;
  updatedAt?: string;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  mood: string;
  genreTag: string;
  trackIds: string[];
  coverSeed: string;
  coverUrl?: string;
  isCurated: boolean;
  ownerId?: string;
  ownerName?: string;
  isPublic: boolean;
}

export interface Artist {
  id: string;
  name: string;
  origin: string;
  universityOrScene: string;
  bio: string;
  genres: string[];
  followers: number;
  coverSeed: string;
  featuredQuote: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  role: 'listener' | 'artist';
  bio: string;
  authProvider: 'firebase-google' | 'local-account';
  followedArtistIds: string[];
  playbackRate: number;
  eqPreset: EQPreset;
  isAdmin?: boolean;
  isRootAdmin?: boolean;
  adminGrantedBy?: string;
}

export interface SavedCredential {
  username: string;
  password: string;
  displayName: string;
  lastUsedAt: string;
}

export interface AiMoodRecommendation {
  curatorNote: string;
  moodSummary: string;
  recommendedTrackIds: string[];
  suggestedPlaylistTitle: string;
}

export interface TrackReview {
  id: string;
  trackId: string;
  authorId: string;
  authorName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
  updatedAt?: string;
  storageSource?: 'firestore' | 'server';
}

export interface PlatformReview {
  id: string;
  authorId: string;
  authorName: string;
  rating: number; // 1..5
  comment: string;
  aspect: string;
  createdAt: string;
  updatedAt?: string;
  storageSource?: 'firestore' | 'server';
}

export interface ListeningHistoryEntry {
  trackId: string;
  title?: string;
  artist?: string;
  playedAt: string;
  playCount: number;
}

export interface TrackMetrics {
  realPlays: number;
  realViews: number;
  updatedAt?: string;
}

export interface AdminUserSummary {
  uid: string;
  username: string;
  displayName: string;
  role: 'listener' | 'artist';
  authProvider: 'firebase-google' | 'local-account';
  isAdmin: boolean;
  isRootAdmin: boolean;
  adminGrantedBy?: string;
  createdAt: string;
  listenCount: number;
}

export interface AdminInvite {
  code: string;
  createdBy: string;
  createdByName: string;
  isActive: boolean;
  usedBy?: string;
  usedByName?: string;
  createdAt: string;
}

export interface AdminOverviewData {
  stats: {
    totalRealUsers: number;
    totalListeners: number;
    totalArtists: number;
    totalAdmins: number;
    totalRealPlays: number;
    totalRealViews: number;
    totalTrackReviews: number;
    totalPlatformReviews: number;
    totalFeedback: number;
    totalCommunityTracks: number;
  };
  users: AdminUserSummary[];
  invites: AdminInvite[];
}
