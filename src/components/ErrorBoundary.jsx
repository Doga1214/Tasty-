import React from 'react';

export function reportClientError({ message, stack = '', source = 'web_ui', url = '' }) {
  try {
    const payload = JSON.stringify({
      message: String(message || 'Unknown error').slice(0, 500),
      stack: String(stack || '').slice(0, 1500),
      source,
      url: String(url || window.location.pathname).slice(0, 300),
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/errors', blob);
    } else {
      fetch('/api/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Never throw from error reporter
  }
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    reportClientError({
      message: error?.message || 'React render error',
      stack: `${error?.stack || ''}\n${errorInfo?.componentStack || ''}`,
      source: 'react_boundary',
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-stone-50 px-6">
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-xl font-black">
              !
            </div>
            <h1 className="text-xl font-extrabold text-stone-900">Something went wrong</h1>
            <p className="text-sm text-stone-600">
              We&apos;ve logged this issue so it can be fixed quickly. Please reload the page to continue.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700 cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
