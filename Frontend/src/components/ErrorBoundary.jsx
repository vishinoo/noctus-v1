import React from 'react';

// Catches render/lifecycle errors in its subtree so a single bad component
// (e.g. a corrupted workflow node) can't blank out the whole app.
export default class ErrorBoundary extends React.Component {
  state = { error: null, resetCount: 0 };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReset = () => {
    this.setState(s => ({ error: null, resetCount: s.resetCount + 1 }));
    this.props.onReset?.();
  };

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback(this.state.error, this.handleReset);
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100%', minHeight: 240, gap: 12, padding: 28, textAlign: 'center',
          background: 'var(--n-card)', color: 'var(--n-ink-2)', fontFamily: 'system-ui, -apple-system, sans-serif',
        }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--n-on-surface)' }}>Something went wrong</div>
          <div style={{ fontSize: 12, color: 'var(--n-ink-5)', maxWidth: 420, lineHeight: 1.5 }}>
            {this.props.message || 'This section hit an error and stopped responding. Your other data is safe.'}
          </div>
          <button
            onClick={this.handleReset}
            style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid #333', background: 'var(--n-border)', color: 'var(--n-on-surface)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, fontSize: 12 }}
          >
            Try again
          </button>
        </div>
      );
    }
    return <React.Fragment key={this.state.resetCount}>{this.props.children}</React.Fragment>;
  }
}
