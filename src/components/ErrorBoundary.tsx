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
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Kutilmagan xatolik yuz berdi',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary:', error, info);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let readable = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        readable = `${parsed.operationType ?? 'firebase'}: ${parsed.error}`;
      }
    } catch {
      // Plain error string
    }

    return (
      <div className="w-full h-[100dvh] bg-[#070b14] text-white flex items-center justify-center p-6">
        <div className="dark-panel panel-gold-edge rounded-2xl p-6 max-w-md w-full text-center">
          <div className="w-12 h-12 rounded-full bg-rose-500/20 border border-rose-400/50 mx-auto mb-3 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-rose-300" />
          </div>
          <h2 className="font-display text-xl font-bold gold-text mb-2">
            Tizimda xatolik yuz berdi
          </h2>
          <p className="text-xs text-slate-300 mb-5 break-words">{readable}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="gold-btn px-5 py-2.5 rounded-lg font-bold text-sm text-[#1a1103] inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Qayta yuklash</span>
          </button>
        </div>
      </div>
    );
  }
}
