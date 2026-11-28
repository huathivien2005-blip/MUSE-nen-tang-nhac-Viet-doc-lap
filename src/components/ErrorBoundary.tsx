import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#fdf8fb] dark:bg-[#110a16] px-6">
          <div className="max-w-md w-full rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-white dark:bg-[#1a1022] p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#1f1229] dark:text-[#f9eff7] mb-2">
              MUSE gặp sự cố tạm thời
            </h1>
            <p className="text-sm text-[#6b5375] dark:text-[#bca4c7] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d92672] to-[#9333ea] text-white text-sm font-medium hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
