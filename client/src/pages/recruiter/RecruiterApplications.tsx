import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  ActionNotice,
  candidateDisplayName,
  ConfirmModal,
  explainError,
  PIPELINE_STAGES,
  StageBadge
} from '../../components/RecruiterShared';
import { ErrorBox, Loading, PageHead, Panel, pickLang, shortDate } from '../../components/ui';
import { useApi, type ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  bulkApplicationsAction,
  fetchMyJobs,
  fetchRecruiterApplications,
  type ApplicationRow,
  type MyJobRow
} from '../../lib/hiringApi';
import { useRecruiterMe } from '../../lib/recruiterMe';
import { ApplicationDrawer } from './ApplicationDrawer';

type Name = { en: string; kn?: string; hi?: string };
interface Role { id: string; title: string; required: { skillId: string; minLevel: number; name: Name | null }[] }

/** N-04 Applications (/recruiter/applications): filters, bulk bar, and candidate review drawer. */
export default function RecruiterApplications() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const { can } = useRecruiterMe();
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [jobId, setJobId] = useState(searchParams.get('jobId') ?? '');
  const [stage, setStage] = useState(searchParams.get('stage') ?? '');
  const [skill, setSkill] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [minFit, setMinFit] = useState('');
  const [maxFit, setMaxFit] = useState('');
  const [sort, setSort] = useState<'recent' | 'fit' | 'stage'>('recent');
  const [page, setPage] = useState(1);

  const [jobs, setJobs] = useState<MyJobRow[]>([]);
  const roles = useApi<{ roles: Role[] }>('/roles');
  const [data, setData] = useState<{ total: number; page: number; pageSize: number; items: ApplicationRow[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(searchParams.get('open'));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);

  useEffect(() => {
    void fetchMyJobs().then((d) => setJobs(d.items)).catch(() => undefined);
  }, []);

  const skillsList = useMemo(() => {
    const m = new Map<string, Name | null>();
    roles.data?.roles.forEach((r) => r.required.forEach((req) => m.set(req.skillId, req.name)));
    return [...m].map(([skillId, name]) => ({ skillId, name }));
  }, [roles.data]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRecruiterApplications({
        q: q.trim() || undefined,
        jobId: jobId || undefined,
        stage: stage || undefined,
        skill: skill || undefined,
        from: from || undefined,
        to: to || undefined,
        minFit: minFit || undefined,
        maxFit: maxFit || undefined,
        sort,
        page,
        pageSize: 20
      });
      setData(res);
      setSelected(new Set());
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [from, jobId, maxFit, minFit, page, q, skill, sort, stage, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleSelect = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleSelectAll = () => {
    if (!data) return;
    if (selected.size === data.items.length) setSelected(new Set());
    else setSelected(new Set(data.items.map((i) => i.id)));
  };

  const runBulk = async (action: 'review' | 'shortlist' | 'reject', reason?: string) => {
    if (selected.size === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await bulkApplicationsAction({
        ids: [...selected],
        action,
        ...(reason ? { reason, confirm: true } : {})
      });
      setBulkRejectOpen(false);
      const okCount = res.results.filter((r) => r.ok).length;
      const failed = res.results.filter((r) => !r.ok);
      const failSummary = failed.length > 0
        ? ` Failed (${failed.length}): ${failed.map((f) => f.message ?? f.id).slice(0, 3).join('; ')}`
        : '';
      setNotice({
        kind: failed.length > 0 && okCount === 0 ? 'err' : 'ok',
        text: `${tr('hiring.applications.bulkDone', { ok: okCount, total: res.results.length })}${failSummary}`
      });
      await load();
    } catch (err) {
      setBulkRejectOpen(false);
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const resetFilters = () => {
    setQ('');
    setJobId('');
    setStage('');
    setSkill('');
    setFrom('');
    setTo('');
    setMinFit('');
    setMaxFit('');
    setSort('recent');
    setPage(1);
    setSearchParams({});
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize))) : 1;
  const canWrite = can('apps.write');

  return (
    <div className="page">
      <PageHead kicker={tr('hiring.applications.kicker')} title={tr('hiring.applications.title')}>
        <select className="select" style={{ width: 180 }} value={sort} aria-label="Sort" onChange={(e) => { setSort(e.target.value as 'recent' | 'fit' | 'stage'); setPage(1); }}>
          <option value="recent">{tr('hiring.applications.sortRecent')}</option>
          <option value="fit">{tr('hiring.applications.sortFit')}</option>
          <option value="stage">{tr('hiring.applications.sortStage')}</option>
        </select>
      </PageHead>

      <ActionNotice notice={notice} onClear={() => setNotice(null)} />

      <Panel title="Filters">
        <div className="panel-body stack">
          <div className="grid g3">
            <input
              className="input"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder={tr('hiring.applications.searchPlaceholder')}
              aria-label={tr('hiring.applications.searchPlaceholder')}
            />
            <select className="select" value={jobId} aria-label={tr('hiring.overview.allJobs')} onChange={(e) => { setJobId(e.target.value); setPage(1); }}>
              <option value="">{tr('hiring.overview.allJobs')}</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
            <select className="select" value={stage} aria-label={tr('hiring.applications.allStages')} onChange={(e) => { setStage(e.target.value); setPage(1); }}>
              <option value="">{tr('hiring.applications.allStages')}</option>
              {PIPELINE_STAGES.map((s) => <option key={s} value={s}>{tr(`hiring.stages.${s}`)}</option>)}
            </select>
          </div>
          <div className="grid g4">
            <select className="select" value={skill} aria-label={tr('hiring.applications.allSkills')} onChange={(e) => { setSkill(e.target.value); setPage(1); }}>
              <option value="">{tr('hiring.applications.allSkills')}</option>
              {skillsList.map((s) => <option key={s.skillId} value={s.skillId}>{pickLang(s.name, lang) || s.skillId}</option>)}
            </select>
            <input className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From date" />
            <input className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To date" />
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" type="number" min={0} max={100} placeholder={tr('hiring.applications.minFit')} value={minFit} onChange={(e) => { setMinFit(e.target.value); setPage(1); }} />
              <input className="input" type="number" min={0} max={100} placeholder={tr('hiring.applications.maxFit')} value={maxFit} onChange={(e) => { setMaxFit(e.target.value); setPage(1); }} />
            </div>
          </div>
          <div className="between" style={{ flexWrap: 'wrap' }}>
            <span className="small muted">{tr('hiring.recruiterDecides')}</span>
            <button type="button" className="btn" onClick={resetFilters}>{tr('hiring.applications.resetFilters')}</button>
          </div>
        </div>
      </Panel>

      <div className="mt-16">
        {error ? (
          <ErrorBox error={error} onRetry={() => void load()} />
        ) : loading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Panel title={tr('hiring.applications.title')}>
            <div className="panel-body small muted">{tr('hiring.applications.empty')}</div>
          </Panel>
        ) : (
          <Panel
            title={tr('hiring.applications.title')}
            aside={tr('hiring.notifications.pageInfo', { page: data.page, pages: totalPages, total: data.total })}
          >
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    {canWrite && (
                      <th style={{ width: 42 }}>
                        <input
                          type="checkbox"
                          aria-label="Select all on page"
                          checked={data.items.length > 0 && selected.size === data.items.length}
                          onChange={toggleSelectAll}
                        />
                      </th>
                    )}
                    <th>{tr('hiring.applications.colCandidate')}</th>
                    <th>{tr('hiring.applications.colJob')}</th>
                    <th>{tr('hiring.applications.colStage')}</th>
                    <th>{tr('hiring.applications.colFit')}</th>
                    <th>{tr('hiring.applications.colRating')}</th>
                    <th>{tr('hiring.applications.colNotes')}</th>
                    <th>{tr('hiring.applications.colApplied')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.id}>
                      {canWrite && (
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Select ${row.pseudonym}`}
                            checked={selected.has(row.id)}
                            onChange={() => toggleSelect(row.id)}
                          />
                        </td>
                      )}
                      <td>
                        <b>{candidateDisplayName(row.pseudonym, row.contact)}</b>
                        {row.contact && <div className="small muted">{row.contact.email}</div>}
                      </td>
                      <td>{row.jobTitle}</td>
                      <td><StageBadge stage={row.stage} /></td>
                      <td><span className="badge ghost">{row.fit}</span></td>
                      <td>{row.rating ? `${row.rating} / 5` : '-'}</td>
                      <td>{row.notesCount}</td>
                      <td className="small muted">{shortDate(row.appliedAt)}</td>
                      <td>
                        <button type="button" className="btn" onClick={() => setActiveId(row.id)}>
                          {tr('hiring.applications.openDetail')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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

      {canWrite && selected.size > 0 && (
        <div className="bulk-bar mt-16" role="region" aria-label="Bulk actions">
          <b>{tr('hiring.applications.bulkSelected', { count: selected.size })}</b>
          <div className="row">
            <button type="button" className="btn" disabled={busy} onClick={() => void runBulk('review')}>
              {tr('hiring.applications.bulkReview')}
            </button>
            <button type="button" className="btn accent" disabled={busy} onClick={() => void runBulk('shortlist')}>
              {tr('hiring.applications.bulkShortlist')}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => setBulkRejectOpen(true)}>
              {tr('hiring.applications.bulkReject')}
            </button>
          </div>
        </div>
      )}

      <ApplicationDrawer
        applicationId={activeId}
        onClose={() => setActiveId(null)}
        onChanged={() => void load()}
      />

      <ConfirmModal
        open={bulkRejectOpen}
        title={`${tr('hiring.rejectConfirmTitle')} (${selected.size} selected)`}
        body={`Reject ${selected.size} selected applications?`}
        requireReason
        busy={busy}
        onConfirm={(reason) => void runBulk('reject', reason)}
        onCancel={() => setBulkRejectOpen(false)}
      />
    </div>
  );
}
