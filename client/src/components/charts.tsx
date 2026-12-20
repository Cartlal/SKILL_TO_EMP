import { useTranslation } from 'react-i18next';

/** Plain SVG charts (no chart library), so the app stays small on patchy connections. */

interface RadarAxis { label: string; required: number; proven: number }

/** Gap map (W1): required level as a dashed outline, proven level as a filled shape, on 0 to 4. */
export function Radar({ axes, size = 300 }: { axes: RadarAxis[]; size?: number }) {
  const { t: tr } = useTranslation();
  const c = size / 2;
  const r = size / 2 - 46;
  const n = Math.max(axes.length, 3);
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + Math.cos(a) * r * (v / 4), c + Math.sin(a) * r * (v / 4)] as const;
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(',')).join(' ');
  return (
    <svg viewBox={`-60 0 ${size + 120} ${size}`} width="100%" style={{ maxWidth: size + 120 }} role="img" aria-label={tr('charts.radarAria')}>
      {[1, 2, 3, 4].map((ring) => <polygon key={ring} points={poly(axes.map(() => ring))} fill="none" stroke="#B9C0D0" strokeWidth={ring === 4 ? 1.2 : 0.8} />)}
      {axes.map((_, i) => { const [x, y] = pt(i, 4); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#DDE1EA" />; })}
      <polygon points={poly(axes.map((a) => a.required))} fill="none" stroke="#6B6B6B" strokeWidth={1.6} strokeDasharray="5 4" />
      <polygon points={poly(axes.map((a) => a.proven))} fill="#111111" stroke="#111111" strokeWidth={2} fillOpacity={0.28} />
      {axes.map((a, i) => {
        const [x, y] = pt(i, 5.1);
        return <text key={a.label} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontFamily="var(--font-body)" fontSize={11} fontWeight={600} fill="#111111">{a.label}</text>;
      })}
    </svg>
  );
}

/** Growth timeline: one line per series, levels 0 to 4 over snapshots. */
export function LineChart({ series, labels, height = 140 }: { series: { name: string; values: number[]; dashed?: boolean }[]; labels: string[]; height?: number }) {
  const { t: tr } = useTranslation();
  const w = 460;
  const pad = 16;
  const n = Math.max(labels.length, 2);
  const x = (i: number) => pad + (i * (w - pad * 2)) / (n - 1);
  const y = (v: number) => height - pad - (v / 4) * (height - pad * 2);
  return (
    <svg viewBox={`0 0 ${w} ${height + 14}`} width="100%" role="img" aria-label={tr('charts.lineAria')}>
      {[1, 2, 3].map((g) => <line key={g} x1={pad} x2={w - pad} y1={y(g)} y2={y(g)} stroke="#DDE1EA" />)}
      {series.map((s) => (
        <g key={s.name}>
          <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.dashed ? '#6B6B6B' : '#111111'} strokeWidth={2} strokeDasharray={s.dashed ? '6 4' : undefined} />
          {s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill="#111111" />)}
        </g>
      ))}
      {labels.map((l, i) => <text key={i} x={x(i)} y={height + 10} textAnchor="middle" fontFamily="var(--font-body)" fontSize={11} fill="#6B6B6B">{l}</text>)}
    </svg>
  );
}

const HEAT = ['var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)', 'var(--heat-5)'];

/** Heat map (W5): darker = more of the section at Working or above. */
export function Heatmap({ columns, rows }: { columns: string[]; rows: { label: string; values: number[] }[] }) {
  const { t: tr } = useTranslation();
  return (
    <div className="table-wrap">
      <table className="t" style={{ tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <th style={{ width: '28%' }}>{tr('charts.heatmapSkill')}</th>
            {columns.map((c) => <th key={c}>{tr('charts.heatmapSec', { sec: c })}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              {r.values.map((v, i) => {
                const shade = Math.min(4, Math.floor(v / 20));
                return (
                  <td
                    key={i}
                    style={{
                      background: HEAT[shade],
                      color: shade >= 3 ? '#FFFFFF' : '#111111',
                      textAlign: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12
                    }}
                  >
                    {v}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Small vertical bar chart (W5 credentials per week). */
export function Bars({ items, height = 120 }: { items: { label: string; value: number }[]; height?: number }) {
  const { t: tr } = useTranslation();
  const max = Math.max(1, ...items.map((i) => i.value));
  const w = 40;
  return (
    <svg viewBox={`0 0 ${Math.max(items.length, 1) * w} ${height + 28}`} width="100%" role="img" aria-label={tr('charts.barsAria')}>
      {items.map((it, i) => {
        const h = (it.value / max) * height;
        return (
          <g key={it.label}>
            <rect x={i * w + 8} y={height - h + 12} width={w - 16} height={h} rx={4} fill={i === items.length - 1 ? '#111111' : '#8FA7E6'} />
            <text x={i * w + w / 2} y={height - h + 8} textAnchor="middle" fontFamily="var(--font-body)" fontSize={11} fill="#6B6B6B">{it.value}</text>
            <text x={i * w + w / 2} y={height + 26} textAnchor="middle" fontFamily="var(--font-body)" fontSize={11} fill="#6B6B6B">{it.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
