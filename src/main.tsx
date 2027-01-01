import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || '');
    const stack = reason instanceof Error ? reason.stack || '' : '';
    if (msg.includes('WebSocket closed without opened') && (stack.includes('@vite/client') || msg.includes('WebSocket'))) {
      event.preventDefault();
    }
  });
}

class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#111013] px-6 text-center text-[#F5F1EB]">
          <h1 className="font-display text-2xl font-semibold">Kathputli Reel Studio</h1>
          <p className="mt-2 max-w-md text-sm text-[#A3998E]">
            The studio hit a display error: {this.state.errorMessage}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#E09F3E] px-4 py-2 text-sm font-semibold text-[#16120D] hover:bg-[#EEB358]"
            >
              Reload Studio
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  window.localStorage.removeItem('kathputli_reel_studio_saved_v1');
                } catch {
                  // ignore storage errors
                }
                window.location.reload();
              }}
              className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-[#E7DFD5] hover:border-[#E09F3E]"
            >
              Reset Saved Drafts
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StudioErrorBoundary>
    <App />
  </StudioErrorBoundary>,
);
