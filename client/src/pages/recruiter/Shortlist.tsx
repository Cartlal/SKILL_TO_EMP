import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Async, PageHead, Panel, shortDate } from '../../components/ui';
import { del, useApi } from '../../lib/api';

interface List { items: { pseudonym: string; roleId: string; fit: number; addedAt: string }[] }

/** Recruiter shortlist with CSV export. */
export default function Shortlist() {
  const { t: tr } = useTranslation();
  const state = useApi<List>('/recruiter/shortlist');
  return (
    <div className="page">
      <PageHead kicker={tr('recruiterShortlist.kicker')} title={tr('recruiterShortlist.title')}>
        <a className="btn primary" href="/api/recruiter/shortlist/export.csv">{tr('recruiterShortlist.exportCsv')}</a>
      </PageHead>
      <Async state={state}>{(d) => (
        <Panel title={tr('recruiterShortlist.candidatesTitle')} aside={tr('recruiterShortlist.savedCount', { count: d.items.length })}>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>{tr('recruiterShortlist.colCandidate')}</th>
                  <th>{tr('recruiterShortlist.colRole')}</th>
                  <th>{tr('recruiterShortlist.colFit')}</th>
                  <th>{tr('recruiterShortlist.colAdded')}</th>
                  <th>{tr('recruiterShortlist.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((i) => (
                  <tr key={i.pseudonym + i.roleId}>
                    <td><Link to={`/recruiter/candidates/${encodeURIComponent(i.pseudonym)}`}><b>{i.pseudonym}</b></Link></td>
                    <td className="mono">{i.roleId}</td>
                    <td>{i.fit}</td>
                    <td className="mono">{shortDate(i.addedAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => void del(`/recruiter/shortlist/${encodeURIComponent(i.pseudonym)}`).then(state.reload)}
                      >
                        {tr('recruiterShortlist.remove')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.items.length === 0 && <div className="panel-body muted">{tr('recruiterShortlist.empty')}</div>}
        </Panel>
      )}</Async>
    </div>
  );
}
