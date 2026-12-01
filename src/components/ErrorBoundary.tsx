import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected application error.',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('NaBil-BOT ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#05060a] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#071318] border-2 border-red-500/60 rounded-2xl p-6 text-center shadow-[0_0_40px_rgba(239,68,68,0.3)]">
            <h2 className="text-lg font-black text-red-400 tracking-wider uppercase mb-2">
              SYSTEM RECOVERY NOTICE
            </h2>
            <p className="text-xs font-mono text-slate-300 mb-4 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              RELOAD SYSTEM
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
