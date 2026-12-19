import { useTranslation } from 'react-i18next';
import { Async, LevelBadge, PageHead, Panel, shortDate } from '../../components/ui';
import { useApi } from '../../lib/api';

interface MyReviewList {
  items: { id: string; skillId: string; reason: string; status: 'open' | 'resolved'; decision: 'confirm' | 'change' | 'reject' | null; resolution: string | null; newLevel: number | null; createdAt: string }[];
}

/** The learner's own review requests, with the reviewer's decision and the reason they wrote. */
export default function MyReviews() {
  const { t: tr } = useTranslation();
  const state = useApi<MyReviewList>('/reviews/me');
  return (
    <div className="page">
      <PageHead kicker={tr('reviews.kicker')} title={tr('reviews.title')} />
      <Async state={state}>{(d) => (
        <Panel title={tr('reviews.listTitle')}>
          {d.items.length === 0 ? (
            <div className="panel-body small muted">{tr('reviews.empty')}</div>
          ) : (
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>{tr('reviews.colSkill')}</th>
                    <th>{tr('reviews.colReason')}</th>
                    <th>{tr('admin.colOpened')}</th>
                    <th>{tr('reviews.colOutcome')}</th>
                    <th>{tr('reviews.colNote')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.skillId}</td>
                      <td className="small">{r.reason}</td>
                      <td className="mono">{shortDate(r.createdAt)}</td>
                      <td>
                        {r.decision === null ? (
                          <span className="badge ghost">{tr('reviews.waiting')}</span>
                        ) : r.decision === 'change' && r.newLevel !== null ? (
                          <span className="row"><span className="badge fill">{tr('reviews.change', { level: r.newLevel })}</span><LevelBadge level={r.newLevel} /></span>
                        ) : (
                          <span className={`badge ${r.decision === 'confirm' ? 'fill' : 'ghost'}`}>{tr(`reviews.${r.decision}`)}</span>
                        )}
                      </td>
                      <td className="small">{r.resolution ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}</Async>
    </div>
  );
}
