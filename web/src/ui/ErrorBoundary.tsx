import { Component, type ReactNode } from 'react';
import s from '../features/shell/BootScreen.module.css';

/** Last-resort boundary: shows the error and a reload button instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }
  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className={s.page}>
        <div className={s.card} role="alert">
          <h1 className={s.title}>Something went wrong</h1>
          <p className={s.text}>Your workspace is saved on the server. Reloading usually fixes this.</p>
          <code className={s.code}>{this.state.error.message}</code>
          <button type="button" onClick={() => location.reload()} style={{ height: 28, padding: '0 12px', borderRadius: 6, border: '1px solid var(--control-border)', background: 'var(--surface)' }}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
