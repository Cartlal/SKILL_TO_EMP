import { Link } from 'react-router-dom';
import { Async, PageHead, Panel, shortDate } from '../../components/ui';
import { del, useApi } from '../../lib/api';

interface List { items: { pseudonym: string; roleId: string; fit: number; addedAt: string }[] }

/** Recruiter shortlist with CSV export. */
export default function Shortlist() {
  const state = useApi<List>('/recruiter/shortlist');
  return (
    <div className="page">
      <PageHead kicker="Recruiter // Saved candidates" title="Shortlist">
        <a className="btn primary" href="/api/recruiter/shortlist/export.csv">Export CSV</a>
      </PageHead>
      <Async state={state}>{(d) => (
        <Panel title="Candidates" aside={`${d.items.length} saved`}>
          <table className="t">
            <thead><tr><th>Candidate</th><th>Role</th><th>Fit</th><th>Added</th><th /></tr></thead>
            <tbody>{d.items.map((i) => (
              <tr key={i.pseudonym + i.roleId}>
                <td><Link to={`/recruiter/candidates/${encodeURIComponent(i.pseudonym)}`}><b>{i.pseudonym}</b></Link></td>
                <td className="mono">{i.roleId}</td><td>{i.fit}</td><td className="mono">{shortDate(i.addedAt)}</td>
                <td><button className="btn" onClick={() => void del(`/recruiter/shortlist/${encodeURIComponent(i.pseudonym)}`).then(state.reload)}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table>
          {d.items.length === 0 && <div className="panel-body muted">No one shortlisted yet.</div>}
        </Panel>
      )}</Async>
    </div>
  );
}
