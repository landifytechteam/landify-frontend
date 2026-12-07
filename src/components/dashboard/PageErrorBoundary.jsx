import { Component } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * Catches a crash inside one dashboard page, so the sidebar and topbar stay
 * and the user sees what happened instead of a blank screen. DashboardLayout
 * keys it by the URL, so moving to another page clears the error.
 */
export class PageErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-xl rounded-xl border border-line bg-white p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-gold-500" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold text-ink">This page couldn't be shown</h1>
        <p className="mt-2 text-sm text-body">
          Something in the data from the server didn't look the way the page expected. Your work elsewhere is safe.
        </p>
        <p className="mt-3 break-words rounded-md bg-canvas px-3 py-2 font-mono text-xs text-body">{String(this.state.error?.message ?? this.state.error)}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => this.setState({ error: null })} className="inline-flex h-11 items-center rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
            Try again
          </button>
          <button type="button" onClick={() => window.history.back()} className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-brand-600">
            Go back
          </button>
        </div>
      </div>
    );
  }
}
