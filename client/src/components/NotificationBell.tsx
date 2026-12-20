import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../lib/api';
import { fetchNotifications, markNotificationsRead, type NotificationItem } from '../lib/hiringApi';
import { ErrorBox, Loading, shortDate } from './ui';

const POLL_MS = 60_000;

export function NotificationBell() {
  const { t: tr } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const data = await fetchNotifications({ page: 1 });
      setUnread(data.unread);
      setItems(data.items.slice(0, 20));
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load notifications'));
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    const timer = window.setInterval(() => {
      void load(false);
    }, POLL_MS);
    const onFocus = () => {
      void load(false);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleOpenItem = async (item: NotificationItem) => {
    if (!item.read) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      try {
        const res = await markNotificationsRead({ ids: [item.id] });
        setUnread(res.unread);
      } catch {
        // Keep optimistic UI state; next poll reconciles.
      }
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const handleMarkAll = async () => {
    try {
      const res = await markNotificationsRead({ all: true });
      setUnread(res.unread);
      setItems((prev) => prev.map((x) => ({ ...x, read: true })));
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to update notifications'));
    }
  };

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notif-btn"
        aria-label={unread > 0 ? tr('hiring.notifications.unreadAria', { count: unread }) : tr('hiring.notifications.bellAria')}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load(items.length === 0);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && <span className="notif-count">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-pop" role="dialog" aria-label={tr('hiring.notifications.title')}>
          <div className="between" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
            <b>{tr('hiring.notifications.title')}</b>
            <button
              type="button"
              className="btn"
              style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
              disabled={unread === 0}
              onClick={() => void handleMarkAll()}
            >
              {tr('hiring.notifications.markAllRead')}
            </button>
          </div>
          <div className="notif-list">
            {loading ? (
              <div style={{ padding: 12 }}><Loading /></div>
            ) : error ? (
              <div style={{ padding: 12 }}><ErrorBox error={error} onRetry={() => void load(true)} /></div>
            ) : items.length === 0 ? (
              <div className="small muted" style={{ padding: 16 }}>{tr('hiring.notifications.empty')}</div>
            ) : (
              items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`notif-item ${item.read ? '' : 'unread'}`.trim()}
                  onClick={() => void handleOpenItem(item)}
                >
                  <div className="between" style={{ gap: 8 }}>
                    <span style={{ fontWeight: item.read ? 500 : 700 }}>{item.title}</span>
                    <span className="row" style={{ gap: 6 }}>
                      {!item.read && <span className="badge fill" style={{ fontSize: 10, padding: '1px 7px' }}>{tr('hiring.notifications.unreadTag')}</span>}
                      <span className="small muted">{shortDate(item.at)}</span>
                    </span>
                  </div>
                  {item.body && <div className="small muted" style={{ marginTop: 4 }}>{item.body}</div>}
                </button>
              ))
            )}
          </div>
          <div style={{ padding: '10px 16px', borderTop: '1px solid var(--line)', textAlign: 'center' }}>
            <Link to="/notifications" className="mono" onClick={() => setOpen(false)}>
              {tr('hiring.notifications.historyLink')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
