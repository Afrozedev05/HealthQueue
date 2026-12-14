import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMessage =
      'Something went wrong while syncing camp data. Please reload the page.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
      };
      if (parsed?.error) {
        displayMessage = parsed.error.includes('permission-denied')
          ? 'Access denied by Firestore security rules. Please ensure you are signed in with an authorized organizer account.'
          : parsed.error;
      }
    } catch {
      if (error?.message) {
        displayMessage = error.message;
      }
    }
    return { hasError: true, message: displayMessage };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-[#D62839] mx-auto" />
            <h1 className="text-xl font-bold text-[#14243A]">
              Unable to Load View
            </h1>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#14243A] text-white text-sm font-semibold hover:bg-[#1e3454]"
            >
              <RotateCcw className="w-4 h-4" />
              Reload HealthQueue
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
