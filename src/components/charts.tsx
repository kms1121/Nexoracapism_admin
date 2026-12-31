import { Table2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { date, dateShort, today } from '../lib/format.ts';
import { Button } from './ui.tsx';

export type Series = { name: string; color: 1 | 2 | 3 | 4; values: number[] };
type Props = {
  title: string;
  intro?: ReactNode;
  kind: 'bars' | 'lines';
  dates: string[];
  series: Series[];
  /** How a value reads in the tooltip and the table. */
  show: (value: number) => string;
  /** How a value reads on the axis. */
  tick?: (value: number) => string;
  whole?: boolean;
  height?: number;
};

const paint = (color: Series['color']) => `var(--series-${color})`;

/** Round steps for the axis: 1, 2 or 5 times a power of ten. */
export function ticks(max: number, whole: boolean): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= raw)!;
  if (whole) step = Math.max(1, Math.round(step));
  const list = [0];
  while (list.at(-1)! < max - step * 1e-9) list.push(step * list.length);
  return list;
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 5 });

/** Days along the bottom. Point, tap or use the arrow keys to read a day; or open the table. */
export function DayChart({ title, intro, kind, dates, series, show, tick = (v) => compact.format(v), whole = false, height = 220 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry!.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, [table]);

  const totals = dates.map((_, i) => (kind === 'bars' ? series.reduce((n, s) => n + s.values[i]!, 0) : Math.max(...series.map((s) => s.values[i]!))));
  const steps = ticks(Math.max(...totals), whole);
  const top = steps.at(-1)!;
  const pad = { left: 12 + Math.max(...steps.map((s) => tick(s).length)) * 7, right: 8, top: 10, bottom: 26 };
  const inner = { w: width - pad.left - pad.right, h: height - pad.top - pad.bottom };
  const band = inner.w / dates.length;
  const x = (i: number) => pad.left + band * (i + 0.5);
  const y = (v: number) => pad.top + inner.h * (1 - v / top);
  const bar = Math.min(24, Math.max(2, band - Math.max(2, band * 0.28)));
  const every = Math.ceil(dates.length / Math.max(2, Math.floor(inner.w / 84)));
  // The last day is still going, so its numbers are lower. Say so instead of showing a sudden drop.
  const last = dates.length - 1;
  const unfinished = dates[last] === today();
  const dayName = (i: number) => date(dates[i]!) + (unfinished && i === last ? ', so far' : '');
  const points = (values: number[], from: number, to: number) => values.slice(from, to).map((v, i) => `${x(from + i).toFixed(1)} ${y(v).toFixed(1)}`).join('L');
  const near = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    setAt(Math.min(dates.length - 1, Math.max(0, Math.floor((clientX - left - pad.left) / band))));
  };
  const summary = `${title}. ${series.map((s) => `${s.name}: ${show(s.values.reduce((a, b) => a + b, 0))} in total`).join('. ')}.`;

  return (
    <section className="card">
      <div className="card-head">
        <div><h2>{title}</h2>{intro && <p>{intro}</p>}</div>
        <Button small kind="quiet" icon={Table2} aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Chart' : 'Table'}</Button>
      </div>
      <div className="pad stack">
        {(series.length > 1 || unfinished) && (
          <div className="legend">
            {series.length > 1 && series.map((s) => <span key={s.name}><i className={`key ${kind === 'bars' ? 'block' : ''}`} style={{ background: paint(s.color) }} />{s.name}</span>)}
            {unfinished && !table && <span className="dim">Today isn’t over yet, so it’s {kind === 'bars' ? 'lighter' : 'dashed'}</span>}
          </div>
        )}
        {table ? (
          <div className="data-table" tabIndex={0} role="region" aria-label={`${title}, as a table`}>
            <table className="table" style={{ display: 'table' }}>
              <thead><tr><th scope="col">Day</th>{series.map((s) => <th key={s.name} scope="col" className="right">{s.name}</th>)}</tr></thead>
              <tbody>{dates.map((d, i) => <tr key={d}><td>{dayName(i)}</td>{series.map((s) => <td key={s.name} className="right" data-label={s.name}>{show(s.values[i]!)}</td>)}</tr>).reverse()}</tbody>
            </table>
          </div>
        ) : (
          <div ref={box} className="chart">
            <svg
              width={width} height={height} role="img" aria-label={summary} tabIndex={0}
              onPointerMove={(e) => near(e.clientX)} onPointerDown={(e) => near(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
              onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (step) { e.preventDefault(); setAt((i) => Math.min(dates.length - 1, Math.max(0, (i ?? dates.length) + step))); }
              }}
            >
              {steps.map((s) => <g key={s}><line x1={pad.left} x2={width - pad.right} y1={y(s)} y2={y(s)} stroke={s === 0 ? 'var(--line-strong)' : 'var(--grid)'} /><text x={pad.left - 8} y={y(s) + 4} textAnchor="end">{tick(s)}</text></g>)}
              {dates.map((d, i) => (dates.length - 1 - i) % every === 0 && <text key={d} x={Math.min(x(i), width - pad.right - 18)} y={height - 6} textAnchor="middle">{dateShort(d)}</text>)}
              {kind === 'bars' && dates.map((d, i) => {
                let base = 0;
                const upper = series.findLastIndex((s) => s.values[i]! > 0);
                return (
                  <g key={d} opacity={at !== null ? (at === i ? 1 : 0.5) : unfinished && i === last ? 0.55 : 1}>
                    {series.map((s, n) => {
                      const value = s.values[i]!;
                      if (value <= 0) return null;
                      const bottom = y(base) - (n > 0 && base > 0 ? 2 : 0);
                      base += value;
                      const h = Math.max(1, bottom - y(base));
                      const r = n === upper ? Math.min(4, bar / 2, h) : 0;
                      const left = x(i) - bar / 2;
                      return <path key={s.name} fill={paint(s.color)} d={`M${left} ${bottom}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />;
                    })}
                  </g>
                );
              })}
              {kind === 'lines' && at !== null && <line x1={x(at)} x2={x(at)} y1={pad.top} y2={pad.top + inner.h} stroke="var(--line-strong)" />}
              {kind === 'lines' && series.map((s) => (
                <g key={s.name}>
                  <path d={`M${points(s.values, 0, unfinished ? last : last + 1)}`} fill="none" stroke={paint(s.color)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {unfinished && last > 0 && <path d={`M${points(s.values, last - 1, last + 1)}`} fill="none" stroke={paint(s.color)} strokeWidth={2} strokeDasharray="3 4" />}
                  <circle cx={x(at ?? last)} cy={y(s.values[at ?? last]!)} r={4} fill={paint(s.color)} stroke="var(--surface)" strokeWidth={2} />
                </g>
              ))}
            </svg>
            {at !== null && (
              <div className="tip" role="status" style={{ top: 0, ...(x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }) }}>
                <span className="dim">{dayName(at)}</span>
                {series.map((s) => <div key={s.name}><i className="key" style={{ background: paint(s.color) }} /><b>{show(s.values[at]!)}</b><span className="muted">{s.name}</span></div>)}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export type Part = { name: string; value: number; text: string; color: 1 | 2 | 3 | 4 };
/** One whole, split into its parts. */
export function Split({ label, parts }: { label: string; parts: Part[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  const share = (p: Part) => (total ? (p.value / total) * 100 : 0);
  const pct = (p: Part) => { const s = share(p); return s > 0 && s < 1 ? '<1%' : `${Math.round(s)}%`; };
  return (
    <div className="stack">
      <div className="split" role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${p.text}, ${pct(p)}`).join('; ')}`}>
        {parts.filter((p) => p.value > 0).map((p) => <i key={p.name} title={`${p.name}: ${p.text} (${pct(p)})`} style={{ flexGrow: p.value, flexBasis: 0, background: paint(p.color), padding: share(p) < 12 ? 0 : undefined, color: `var(--on-series-${p.color})` }}>{share(p) >= 12 && pct(p)}</i>)}
      </div>
      <div className="lines">
        {parts.map((p) => <div key={p.name}><span className="row"><i className="key block" style={{ background: paint(p.color) }} />{p.name}</span><span className="num strong">{p.text}</span></div>)}
      </div>
    </div>
  );
}
