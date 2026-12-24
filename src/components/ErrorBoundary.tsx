import React from 'react';
import { BRAND_LOGO_URL } from '../constants';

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
    let message = 'Something went wrong while loading this page.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error.includes('Quota exceeded')
          ? 'Daily database quota reached. Quota resets at midnight Pacific.'
          : 'Unable to complete that request. Please refresh and try again.';
      }
    } catch {
      if (error.message && error.message.length < 180) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center px-6 text-center">
          <div className="bg-black px-8 py-6 mb-6">
            <img
              src={BRAND_LOGO_URL}
              alt="Fashion 612 — Since 2026"
              className="h-24 w-auto object-contain mx-auto"
              referrerPolicy="no-referrer"
            />
          </div>
          <h1 className="font-display text-3xl text-[#111111] mb-2">
            Temporarily Unavailable
          </h1>
          <p className="text-sm text-[#5C564E] max-w-md mb-6">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 bg-[#111111] text-white text-sm font-medium hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
          >
            Reload Fashion 612
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
