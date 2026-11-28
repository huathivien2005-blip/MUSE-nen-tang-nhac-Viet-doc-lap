const OFFLINE_ACCOUNTS_KEY = 'muse_offline_accounts_v1';

interface StoredOfflineAccount {
  uid: string;
  username: string;
  displayName: string;
  role: 'listener' | 'artist';
  salt: string;
  passwordDigest: string;
  createdAt: string;
}

function readAccounts(): StoredOfflineAccount[] {
  try {
    const raw = localStorage.getItem(OFFLINE_ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as StoredOfflineAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(list: StoredOfflineAccount[]): void {
  try {
    localStorage.setItem(OFFLINE_ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function digestPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function offlineRegisterAccount(
  username: string,
  password: string,
  displayName: string,
  role: 'listener' | 'artist'
): Promise<{ token: string; user: Record<string, unknown> }> {
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const cleanName = String(displayName || username || '').trim();

  if (cleanUser.length < 2 || cleanUser.length > 40 || !/^[a-z0-9_.\-]+$/i.test(cleanUser)) {
    throw new Error(
      'Tên tài khoản từ 2–40 ký tự, chỉ gồm chữ cái, số, dấu gạch dưới hoặc dấu chấm.'
    );
  }
  if (cleanPass.length < 4) {
    throw new Error('Mật khẩu cần tối thiểu 4 ký tự.');
  }

  const accounts = readAccounts();
  if (accounts.some((a) => a.username === cleanUser)) {
    throw new Error('Tên tài khoản này đã tồn tại. Vui lòng chọn tên khác hoặc đăng nhập.');
  }

  const salt = generateSalt();
  const passwordDigest = await digestPassword(cleanPass, salt);
  const uid = `u_local_${cleanUser}_${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const record: StoredOfflineAccount = {
    uid,
    username: cleanUser,
    displayName: cleanName || cleanUser,
    role: role === 'artist' ? 'artist' : 'listener',
    salt,
    passwordDigest,
    createdAt: now,
  };

  writeAccounts([record, ...accounts].slice(0, 25));

  return {
    token: `offline:${uid}`,
    user: {
      uid: record.uid,
      username: record.username,
      displayName: record.displayName,
      role: record.role,
      bio: '',
      followedArtistIds: [],
      playbackRate: 1,
      eqPreset: 'balanced',
      favorites: [],
      playlists: [],
      queueState: {
        queueIds: [],
        autoRadio: true,
        repeatMode: 'off',
        shuffle: false,
      },
      listeningHistory: [],
    },
  };
}

export async function offlineLoginAccount(
  username: string,
  password: string
): Promise<{ token: string; user: Record<string, unknown> } | null> {
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const accounts = readAccounts();
  const found = accounts.find((a) => a.username === cleanUser);
  if (!found) return null;

  const attempted = await digestPassword(cleanPass, found.salt);
  if (attempted !== found.passwordDigest) {
    throw new Error('Mật khẩu chưa đúng. Vui lòng thử lại.');
  }

  return {
    token: `offline:${found.uid}`,
    user: {
      uid: found.uid,
      username: found.username,
      displayName: found.displayName,
      role: found.role,
      bio: '',
      followedArtistIds: [],
      playbackRate: 1,
      eqPreset: 'balanced',
      favorites: [],
      playlists: [],
      queueState: {
        queueIds: [],
        autoRadio: true,
        repeatMode: 'off',
        shuffle: false,
      },
      listeningHistory: [],
    },
  };
}
