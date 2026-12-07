import React from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';
import type { Lang } from '../types/kagoj';

interface ErrorBoundaryProps {
  lang?: Lang;
  children: React.ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Kagoj view error:', error);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      const isBn = this.props.lang === 'bn';
      return (
        <div
          role="alert"
          className="kagoj-bx rounded-2xl p-6 text-center space-y-4 my-4 mx-auto max-w-md border border-emerald-500/25 bg-white/80 dark:bg-zinc-900/80 text-slate-900 dark:text-slate-100"
        >
          <div className="w-11 h-11 mx-auto rounded-xl flex items-center justify-center bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertTriangle size={20} strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">
              {this.props.fallbackTitle ||
                (isBn ? 'কিছু একটা সমস্যা হয়েছে' : 'Something went wrong')}
            </h2>
            <p className="text-xs opacity-75 leading-relaxed">
              {isBn
                ? 'অফলাইন বা নেটওয়ার্ক পরিবর্তনের কারণে অংশটি লোড হয়নি। আবার চেষ্টা করো।'
                : 'This view could not load cleanly. Try reloading it.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="apple-tactile h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer bg-emerald-600 text-white"
            >
              <RotateCcw size={14} strokeWidth={1.75} />
              <span>{isBn ? 'আবার চেষ্টা করো' : 'Retry'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="apple-tactile h-9 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer border border-current/20"
            >
              <span>{isBn ? 'রিলোড' : 'Reload App'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
