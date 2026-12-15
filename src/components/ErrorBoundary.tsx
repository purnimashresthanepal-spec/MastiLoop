import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Something unexpected happened.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('MastiLoop ErrorBoundary caught:', error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F7FC] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-sm space-y-4 text-center">
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4F4] text-[#D93D43]">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="font-display text-xl font-semibold text-[#201C2B]">
              Something went wrong
            </h1>
            <p className="text-sm leading-relaxed text-[#716D7D]">
              We ran into a connection or permission issue while loading your MastiLoop space.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload MastiLoop
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
