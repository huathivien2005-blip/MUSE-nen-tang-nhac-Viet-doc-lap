import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, LogIn, Trash2, UserPlus, X } from 'lucide-react';
import { SavedCredential } from '../types/music';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedCredentials: SavedCredential[];
  onRemoveSavedCredential: (username: string) => void;
  onLocalLogin: (username: string, password: string, remember: boolean) => Promise<void>;
  onLocalRegister: (
    username: string,
    password: string,
    displayName: string,
    role: 'listener' | 'artist',
    remember: boolean
  ) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  savedCredentials,
  onRemoveSavedCredential,
  onLocalLogin,
  onLocalRegister,
  onGoogleLogin,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState(savedCredentials[0]?.username || '');
  const [password, setPassword] = useState(savedCredentials[0]?.password || '');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'listener' | 'artist'>('listener');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await onLocalLogin(username, password, remember);
      } else {
        await onLocalRegister(username, password, displayName || username, role, remember);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác thực. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await onGoogleLogin();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể đăng nhập bằng Google. Vui lòng thử lại.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSavedLogin = async (cred: SavedCredential) => {
    setError('');
    setLoading(true);
    try {
      await onLocalLogin(cred.username, cred.password, true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập nhanh thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản MUSE"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#191022] border border-[#eadceb] dark:border-[#322040] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#eadceb] dark:border-[#322040]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1f1229] dark:text-[#f9eff7]">
              {mode === 'login' ? 'Đăng nhập MUSE' : 'Tạo hồ sơ cá nhân'}
            </h2>
            <p className="text-xs text-[#7a6085] dark:text-[#b79ec3] mt-0.5">
              Đồng bộ playlist, bài hát yêu thích và nhạc đã đăng trên mọi thiết bị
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

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#f6edf5] dark:bg-[#241631]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                  : 'text-[#6e5579] dark:text-[#b79ec3]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-[#352147] text-[#c21867] dark:text-[#f9a8d4]'
                  : 'text-[#6e5579] dark:text-[#b79ec3]'
              }`}
            >
              Đăng ký nhanh
            </button>
          </div>

          {/* Saved Password Quick Access */}
          {mode === 'login' && savedCredentials.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#6e5579] dark:text-[#b79ec3]">
                Mật khẩu đã lưu trên thiết bị này
              </p>
              <div className="space-y-2">
                {savedCredentials.map((cred) => (
                  <div
                    key={cred.username}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[#eadceb] dark:border-[#362346] bg-[#fdf9fc] dark:bg-[#20142b]"
                  >
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleQuickSavedLogin(cred)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0"
                    >
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#d92672] to-[#9333ea] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                        {cred.displayName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#1f1229] dark:text-white truncate">
                          {cred.displayName}
                        </div>
                        <div className="text-xs text-[#7a6085] dark:text-[#b79ec3] truncate">
                          @{cred.username} · Truy cập 1 chạm
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSavedCredential(cred.username)}
                      aria-label={`Xóa mật khẩu đã lưu của ${cred.username}`}
                      className="p-1.5 rounded-lg text-[#8c7198] hover:text-rose-600 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Username & Password Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Tên tài khoản
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ví dụ: minhha_indie"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
              />
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                    Tên hiển thị / nghệ danh
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Minh Hà Acoustic"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                    Vai trò tài khoản
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole('listener')}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors ${
                        role === 'listener'
                          ? 'border-[#d92672] bg-[#fdf0f6] dark:bg-[#311635] text-[#c21867] dark:text-[#f9a8d4]'
                          : 'border-[#e3d2e6] dark:border-[#3a254b] text-[#6e5579] dark:text-[#b79ec3]'
                      }`}
                    >
                      Người nghe nhạc
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('artist')}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors ${
                        role === 'artist'
                          ? 'border-[#9333ea] bg-[#f5efff] dark:bg-[#2a173d] text-[#7e22ce] dark:text-[#d8b4fe]'
                          : 'border-[#e3d2e6] dark:border-[#3a254b] text-[#6e5579] dark:text-[#b79ec3]'
                      }`}
                    >
                      Nghệ sĩ độc lập
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#563f61] dark:text-[#cbb5d6] mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-[#fdf8fb] dark:bg-[#130c1b] text-sm text-[#1f1229] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d92672]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7a6085] hover:text-[#1f1229] dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 accent-[#d92672] rounded"
              />
              <span className="text-xs text-[#563f61] dark:text-[#cbb5d6] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#d92672]" />
                Lưu mật khẩu để tự động đăng nhập cho những lần sau
              </span>
            </label>

            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{loading ? 'Đang tạo hồ sơ...' : 'Đăng ký tài khoản'}</span>
                </>
              )}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#eadceb] dark:border-[#322040]" />
            <span className="mx-3 text-xs text-[#8c7198] dark:text-[#a188ad]">hoặc</span>
            <div className="flex-grow border-t border-[#eadceb] dark:border-[#322040]" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogle}
            className="w-full py-2.5 px-4 rounded-xl border border-[#e3d2e6] dark:border-[#3a254b] bg-white dark:bg-[#231530] hover:bg-[#fdf5fa] dark:hover:bg-[#2b1a3a] text-sm font-medium text-[#1f1229] dark:text-white transition-colors flex items-center justify-center gap-2.5"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.6 2.8C6.1 7.2 8.8 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.2 14.8c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3L1.6 7.4C.6 9.4 0 11.6 0 14s.6 4.6 1.6 6.6l3.6-2.8z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.2 0-5.9-2.2-6.8-5.1l-3.6 2.8C3.5 20.9 7.4 24 12 24z"
              />
            </svg>
            <span>Tiếp tục với Google (Đồng bộ Firestore)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
