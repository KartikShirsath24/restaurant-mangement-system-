import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
        if (parsed.error) {
          friendly = `Database access issue${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
        }
      } catch {
        // Non-JSON error message, display as-is
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F6F3] p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E4DE] rounded-xl p-6 text-center">
            <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-lg font-semibold text-[#141615] mb-2">Something went wrong</h1>
            <p className="text-sm text-[#5C625E] mb-5 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#141615] text-white text-sm font-medium rounded-lg hover:bg-[#2a2e2c] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
