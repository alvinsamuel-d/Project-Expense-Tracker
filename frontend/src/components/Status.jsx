import { EmptyArt } from './Art.jsx';

export function Loading({ text = 'Loading...' }) {
  return <p className="muted" role="status">{text}</p>;
}

export function ErrorNote({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="alert error" role="alert">
      {error.message || String(error)}
      {onRetry && <button className="btn ghost small" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty"><EmptyArt /><p>{children}</p></div>;
}
