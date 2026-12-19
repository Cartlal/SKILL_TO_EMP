import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ErrorBox, LEVEL_INDICES, LevelBadge, Loading, PageHead, Panel, pickLang } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type LocalizedName = { en: string; kn?: string; hi?: string };
interface Role {
  id: string;
  title: string;
  openPosts: number;
  required: { skillId: string; minLevel: number; name: LocalizedName | null }[];
}
interface Card {
  rank: number;
  pseudonym: string;
  credentialStatus: string;
  unproctored: boolean;
  chips: { skillId: string; name: LocalizedName; level: number }[];
  evidenceSources: string[];
  fit: number;
}
interface SearchResult {
  total: number;
  blind: boolean;
  cards: Card[];
  parsedNeed: null | { skills: { skillId: string; minLevel: number }[]; unmatched: string[] };
}

/** W3 Recruiter search: filter by proven level, blind by default, ranked by fit. */
export default function Search() {
  const { t: tr } = useTranslation();
  const roles = useApi<{ roles: Role[] }>('/roles');
  const { lang } = useAuth();
  const [roleId, setRoleId] = useState('J02');
  const [filters, setFilters] = useState<{ skillId: string; minLevel: number; name: LocalizedName | null }[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [blind, setBlind] = useState(true);
  const [includeProject, setIncludeProject] = useState(true);
  const [need, setNeed] = useState('');
  const [res, setRes] = useState<SearchResult | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [shortlisted, setShortlisted] = useState<Set<string>>(new Set());
  const role = roles.data?.roles.find((r) => r.id === roleId);

  useEffect(() => {
    if (role) {
      setFilters(role.required.map((q) => ({ skillId: q.skillId, minLevel: q.minLevel, name: q.name })));
    }
  }, [role]);

  const search = async () => {
    setError(null);
    try {
      setRes(
        await post<SearchResult>('/recruiter/search', {
          roleId,
          skills: filters.map(({ skillId, minLevel }) => ({ skillId, minLevel })),
          verifiedOnly,
          includeProject,
          blind,
          ...(need.trim() && { need: need.trim() })
        })
      );
    } catch (err) {
      setError(err as Error);
    }
  };

  useEffect(() => {
    if (role) void search();
  }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  const shortlist = async (pseudonym: string) => {
    try {
      await post('/recruiter/shortlist', { roleId, pseudonym });
      setShortlisted(new Set([...shortlisted, pseudonym]));
    } catch (err) {
      setError(err as Error);
    }
  };

  return (
    <div className="page">
      <PageHead
        kicker={tr('recruiterSearch.kicker', { role: role?.title ?? tr('recruiterSearch.roleFallback'), posts: role?.openPosts ?? 0 })}
        title={tr('recruiterSearch.title')}
      >
        {blind && <span className="badge fill">{tr('recruiterSearch.blindOn')}</span>}
        <a className="btn" href="/api/recruiter/shortlist/export.csv">{tr('recruiterSearch.exportShortlist')}</a>
      </PageHead>
      <div className="grid g-side">
        <Panel
          title={tr('recruiterSearch.filtersTitle')}
          aside={
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px' }}
              onClick={() => role && setFilters(role.required.map((q) => ({ skillId: q.skillId, minLevel: q.minLevel, name: q.name })))}
            >
              {tr('recruiterSearch.reset')}
            </button>
          }
        >
          <div className="panel-body stack">
            <label className="field">
              <span className="mono">{tr('recruiterSearch.role')}</span>
              <select className="select" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.data?.roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="mono">{tr('recruiterSearch.describeNeed')}</span>
              <input
                className="input"
                value={need}
                onChange={(e) => setNeed(e.target.value)}
                placeholder={tr('recruiterSearch.needPlaceholder')}
              />
            </label>
            <span className="mono">{tr('recruiterSearch.minLevelHeading')}</span>
            {filters.map((f, i) => (
              <div key={f.skillId} className="between" style={{ gap: 8 }}>
                <span className="small">{f.name ? pickLang(f.name, lang) : f.skillId}</span>
                <select
                  className="select"
                  style={{ width: 136 }}
                  value={f.minLevel}
                  aria-label={f.name ? pickLang(f.name, lang) : f.skillId}
                  onChange={(e) => setFilters(filters.map((x, j) => (j === i ? { ...x, minLevel: Number(e.target.value) } : x)))}
                >
                  {LEVEL_INDICES.map((n) => (
                    <option key={n} value={n}>
                      &gt;= {n === 0 ? tr('recruiterSearch.anyLevel') : tr(`common.levels.${n}`)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <label className="check">
              <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
              <span><b>{tr('recruiterSearch.verifiedOnly')}</b><br /><span className="small muted">{tr('recruiterSearch.verifiedOnlyHint')}</span></span>
            </label>
            <label className="check">
              <input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} />
              <span><b>{tr('recruiterSearch.blindMode')}</b><br /><span className="small muted">{tr('recruiterSearch.blindModeHint')}</span></span>
            </label>
            <label className="check">
              <input type="checkbox" checked={includeProject} onChange={(e) => setIncludeProject(e.target.checked)} />
              <span><b>{tr('recruiterSearch.projectVerified')}</b><br /><span className="small muted">{tr('recruiterSearch.projectVerifiedHint')}</span></span>
            </label>
            <button type="button" className="btn primary block" onClick={() => void search()}>{tr('recruiterSearch.applyFilters')}</button>
          </div>
        </Panel>
        <div className="stack">
          <ErrorBox error={error} />
          {!res ? (
            <Loading />
          ) : (
            <>
              <div className="between" style={{ flexWrap: 'wrap' }}>
                <span>
                  <span className="display h2">{res.total}</span>{' '}
                  <span className="mono">{tr('recruiterSearch.candidatesRanked')}</span>
                </span>
                <span className="mono">{tr('recruiterSearch.sortFit')}</span>
              </div>
              {res.parsedNeed && res.parsedNeed.unmatched.length > 0 && (
                <div className="notice small">{tr('recruiterSearch.unmatched', { terms: res.parsedNeed.unmatched.join(', ') })}</div>
              )}
              {res.cards.length === 0 && <div className="notice small">{tr('recruiterSearch.empty')}</div>}
              {res.cards.map((c) => {
                const sources = c.evidenceSources
                  .map((s) => {
                    const key = s.replace('-verified', '');
                    return tr(`recruiterSearch.sourceShort.${key}`, { defaultValue: key });
                  })
                  .join(' + ');
                return (
                  <section key={c.pseudonym} className="panel">
                    <div className="panel-body between candidate-card">
                      <div className="stack" style={{ minWidth: 0 }}>
                        <div className="row">
                          <span className="mono muted">{String(c.rank).padStart(2, '0')}</span>
                          <b>{c.pseudonym}</b>
                          <span className={`badge ${c.credentialStatus === 'valid' ? 'fill' : ''}`.trim()}>
                            {tr(`recruiterSearch.credentialStatus.${c.credentialStatus}`, { defaultValue: c.credentialStatus })}
                          </span>
                          {c.unproctored && <span className="badge ghost">{tr('recruiterSearch.unproctored')}</span>}
                        </div>
                        <div className="row">
                          {c.chips.map((ch) => (
                            <span key={ch.skillId} className="row small">
                              {pickLang(ch.name, lang)} <LevelBadge level={ch.level} />
                            </span>
                          ))}
                        </div>
                        <span className="mono muted">{tr('recruiterSearch.evidenceLine', { sources })}</span>
                      </div>
                      <div className="stack candidate-actions">
                        <div>
                          <span className="big">{c.fit}</span>
                          <div className="mono">{tr('recruiterSearch.fitScore')}</div>
                        </div>
                        <Link className="btn" to={`/recruiter/candidates/${encodeURIComponent(c.pseudonym)}`}>
                          {tr('recruiterSearch.viewEvidence')}
                        </Link>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => void shortlist(c.pseudonym)}
                          disabled={shortlisted.has(c.pseudonym)}
                        >
                          {shortlisted.has(c.pseudonym) ? tr('recruiterSearch.shortlisted') : tr('recruiterSearch.shortlist')}
                        </button>
                      </div>
                    </div>
                  </section>
                );
              })}
              <p className="small muted">{tr('recruiterSearch.blindDisclaimer')}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
