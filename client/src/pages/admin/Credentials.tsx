import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Async, PageHead, Panel, shortDate } from '../../components/ui';
import { post, useApi } from '../../lib/api';

interface Row { id: string; pseudonym: string; roleId: string; skills: number; status: 'active' | 'revoked'; issuedAt: string; revokedAt: string | null; revokeReason: string | null; signatureValid: boolean }

/** Admin: find any credential, see the server's own signature check, revoke it or undo a revoke. */
export default function Credentials() {
  const { t: tr } = useTranslation();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'revoked'>('all');
  const [page, setPage] = useState(1);
  const state = useApi<{ total: number; pageSize: number; items: Row[] }>(`/admin/credentials?${new URLSearchParams({ status, page: String(page), ...(q ? { q } : {}) })}`);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => { setQ(typed.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(id);
  }, [typed]);

  const act = async (r: Row, kind: 'revoke' | 'reinstate') => {
    const reason = (window.prompt(tr(kind === 'revoke' ? 'creds.revokeWhy' : 'creds.reinstateWhy', { id: r.id })) ?? '').trim();
    if (reason.length < 3) return;
    setError('');
    try { await post(`/admin/credentials/${r.id}/${kind}`, { reason }); state.reload(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div className="page">
      <PageHead kicker={tr('creds.kicker')} title={tr('creds.title')}>
        <input className="input" style={{ minWidth: 240 }} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tr('creds.search')} aria-label={tr('creds.search')} />
      </PageHead>
      <div className="seg" role="tablist" style={{ marginBottom: 12 }}>
        {(['all', 'active', 'revoked'] as const).map((s) => <button key={s} type="button" className={status === s ? 'on' : ''} onClick={() => { setStatus(s); setPage(1); }}>{tr(`creds.${s}`)}</button>)}
      </div>
      {error && <div className="small" role="alert" style={{ marginBottom: 8 }}>{error}</div>}
      <Async state={state}>{(d) => (
        <Panel title={tr('creds.title')} aside={tr('creds.total', { count: d.total })}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>{tr('creds.id')}</th><th>{tr('creds.holder')}</th><th>{tr('creds.role')}</th><th>{tr('creds.skills')}</th><th>{tr('creds.issued')}</th><th>{tr('creds.state')}</th><th>{tr('creds.signature')}</th><th /></tr></thead>
              <tbody>
                {d.items.map((r) => (
                  <tr key={r.id}>
                    <td className="mono"><Link to={`/verify/${r.id}`}>{r.id}</Link></td>
                    <td>{r.pseudonym}</td>
                    <td className="mono">{r.roleId}</td>
                    <td className="mono">{r.skills}</td>
                    <td className="mono">{shortDate(r.issuedAt)}</td>
                    <td><span className={`badge ${r.status === 'active' ? 'fill' : 'ghost'}`} title={r.revokeReason ?? ''}>{tr(`creds.${r.status}`)}</span></td>
                    <td><span className={`badge ${r.signatureValid ? '' : 'ghost'}`}>{r.signatureValid ? tr('creds.valid') : tr('creds.invalid')}</span></td>
                    <td>{r.status === 'active'
                      ? <button type="button" className="btn" onClick={() => void act(r, 'revoke')}>{tr('creds.revoke')}</button>
                      : <button type="button" className="btn" onClick={() => void act(r, 'reinstate')}>{tr('creds.reinstate')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row" style={{ padding: 12 }}>
            <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr('creds.prev')}</button>
            <span className="mono small">{page} / {Math.max(1, Math.ceil(d.total / d.pageSize))}</span>
            <button type="button" className="btn" disabled={page >= Math.ceil(d.total / d.pageSize)} onClick={() => setPage(page + 1)}>{tr('creds.next')}</button>
          </div>
        </Panel>
      )}</Async>
    </div>
  );
}
