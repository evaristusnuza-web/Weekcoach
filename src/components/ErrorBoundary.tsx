import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * If something breaks, the user sees a calm message and a reload button
 * instead of a blank page. Their data is untouched.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WeekCoach stopped unexpectedly:', error.message, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas px-6">
        <div className="card max-w-md text-center">
          <h1 className="text-xl">WeekCoach hit a problem</h1>
          <p className="mt-2 text-muted">
            Your week is safe. Reloading usually fixes it. If it keeps happening, the message below
            helps whoever maintains the app.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-surface-2 p-3 text-left text-xs">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            className="btn btn-primary mt-4"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
