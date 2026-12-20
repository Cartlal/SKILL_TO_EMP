import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ErrorBox, Loading, PageHead, Panel, shortDate } from '../components/ui';
import type { ApiError } from '../lib/api';
import {
  fetchNotifications,
  markNotificationsRead,
  type NotificationItem,
  type NotificationList
} from '../lib/hiringApi';

/** Notification history screen (/notifications) shared across all authenticated roles. */
export default function Notifications() {
  const { t: tr } = useTranslation();
  const navigate = useNavigate();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<NotificationList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchNotifications({ unread: unreadOnly ? true : undefined, page }));
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const openItem = async (item: NotificationItem) => {
    if (!item.read) {
      await markNotificationsRead({ ids: [item.id] }).catch(() => undefined);
    }
    if (item.link) navigate(item.link);
    else void load();
  };

  const markOne = async (id: string) => {
    try {
      await markNotificationsRead({ ids: [id] });
      await load();
    } catch (err) {
      setError(err as Error);
    }
  };

  const markAll = async () => {
    try {
      await markNotificationsRead({ all: true });
      await load();
    } catch (err) {
      setError(err as Error);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize))) : 1;

  return (
    <div className="page">
      <PageHead kicker={tr('hiring.notifications.kicker')} title={tr('hiring.notifications.historyLink')}>
        <div className="seg" role="group" aria-label={tr('hiring.notifications.title')}>
          <button
            type="button"
            className={!unreadOnly ? 'on' : ''}
            onClick={() => { setUnreadOnly(false); setPage(1); }}
          >
            {tr('hiring.notifications.filterAll')}
          </button>
          <button
            type="button"
            className={unreadOnly ? 'on' : ''}
            onClick={() => { setUnreadOnly(true); setPage(1); }}
          >
            {tr('hiring.notifications.filterUnread')}
          </button>
        </div>
        <button
          type="button"
          className="btn primary"
          disabled={!data || data.unread === 0}
          onClick={() => void markAll()}
        >
          {tr('hiring.notifications.markAllRead')}
        </button>
      </PageHead>

      {error ? (
        <ErrorBox error={error} onRetry={() => void load()} />
      ) : loading || !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <Panel title={tr('hiring.notifications.title')}>
          <div className="panel-body small muted">{tr('hiring.notifications.empty')}</div>
        </Panel>
      ) : (
        <Panel
          title={tr('hiring.notifications.title')}
          aside={tr('hiring.notifications.pageInfo', { page: data.page, pages: totalPages, total: data.total })}
        >
          {data.items.map((item) => (
            <div
              key={item.id}
              className="list-row between"
              style={{ flexWrap: 'wrap', background: item.read ? undefined : '#fff9f0' }}
            >
              <div className="stack" style={{ gap: 4, flex: 1, minWidth: 220 }}>
                <div className="row" style={{ gap: 8 }}>
                  {!item.read && <span className="badge fill">{tr('hiring.notifications.unreadTag')}</span>}
                  <span className="badge ghost">{tr('hiring.inAppChannel')}</span>
                  <b style={{ fontWeight: item.read ? 600 : 700 }}>{item.title}</b>
                  <span className="small muted">{shortDate(item.at)}</span>
                </div>
                {item.body && <div className="small">{item.body}</div>}
              </div>
              <div className="row">
                {!item.read && (
                  <button type="button" className="btn" onClick={() => void markOne(item.id)}>
                    {tr('hiring.notifications.markRead')}
                  </button>
                )}
                {item.link && (
                  <button type="button" className="btn primary" onClick={() => void openItem(item)}>
                    Open
                  </button>
                )}
              </div>
            </div>
          ))}
          {totalPages > 1 && (
            <div className="panel-body between">
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                {tr('hiring.notifications.prev')}
              </button>
              <span className="small muted">
                {tr('hiring.notifications.pageInfo', { page: data.page, pages: totalPages, total: data.total })}
              </span>
              <button type="button" className="btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {tr('hiring.notifications.next')}
              </button>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
