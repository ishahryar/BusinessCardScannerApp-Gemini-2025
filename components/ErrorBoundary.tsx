import React from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render-time errors so a single bad component shows a readable message
 * instead of a blank white page.
 */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Unhandled error in component tree:', error, info);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="min-h-screen bg-dark-bg text-dark-text flex items-center justify-center p-6">
        <div className="bg-dark-card border border-red-700 rounded-lg p-6 max-w-lg w-full">
          <h1 className="text-xl font-bold text-white mb-2">Something went wrong</h1>
          <p className="text-dark-text-secondary mb-4">
            The app hit an unexpected error and could not continue.
          </p>
          <pre className="bg-gray-900 text-red-300 text-sm p-3 rounded-md overflow-x-auto whitespace-pre-wrap">
            {error.message}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 w-full bg-brand-primary hover:bg-brand-primary/90 text-white font-bold py-2 px-4 rounded-md transition"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
