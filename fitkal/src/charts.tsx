import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Kabın gerçek genişliği: SVG piksel ölçüsünde çizilir, yazılar ölçeklenmez */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** 0'dan başlayan eksen için yuvarlak üst sınır */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const compact = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)} bin` : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }));

export interface Point {
  /** eksende görünen kısa etiket */
  label: string;
  /** dokununca okunan uzun etiket */
  title: string;
  value: number | undefined;
}

interface ChartBase {
  data: Point[];
  /** CSS rengi, ör. var(--c-water) */
  color: string;
  format: (v: number) => string;
  goal?: number;
  goalLabel?: string;
  height?: number;
  /** Tablo görünümünde sütun başlığı */
  valueName: string;
}

/** Veri tablosu: renk ve grafik okunamadığında değerler buradan okunur */
function ValuesTable({ data, format, valueName }: Pick<ChartBase, 'data' | 'format' | 'valueName'>) {
  return (
    <details className="values">
      <summary>Değerler</summary>
      <table>
        <thead>
          <tr>
            <th>Tarih</th>
            <th>{valueName}</th>
          </tr>
        </thead>
        <tbody>
          {[...data].reverse().map((p) => (
            <tr key={p.title}>
              <td>{p.title}</td>
              <td>{p.value === undefined ? '–' : format(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function Readout({ p, format }: { p?: Point; format: (v: number) => string }) {
  if (!p) return <p className="readout">&nbsp;</p>;
  return (
    <p className="readout">
      <span className="muted">{p.title}</span> <strong>{p.value === undefined ? 'kayıt yok' : format(p.value)}</strong>
    </p>
  );
}

const PAD = { l: 40, r: 8, t: 10, b: 22 };
/** Hedef çizgisinin değeri çizim alanının sağında yazılır: sütunların üstüne binmez */
const GOAL_GUTTER = 34;

/** Sütun grafiği: tek seri, hedef çizgisi, dokununca değer */
export function ColumnChart({ data, color, format, goal, goalLabel = 'Hedef', height = 150, valueName }: ChartBase) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const lastWithValue = data.map((d) => d.value !== undefined).lastIndexOf(true);
  const [sel, setSel] = useState(lastWithValue >= 0 ? lastWithValue : data.length - 1);
  useEffect(() => setSel(lastWithValue >= 0 ? lastWithValue : data.length - 1), [data.length, lastWithValue]);

  const max = niceMax(Math.max(goal ?? 0, ...data.map((d) => d.value ?? 0)));
  const hasGoal = goal !== undefined && goal > 0;
  const right = PAD.r + (hasGoal ? GOAL_GUTTER : 0);
  const iw = Math.max(0, width - PAD.l - right);
  const ih = height - PAD.t - PAD.b;
  const slot = data.length ? iw / data.length : 0;
  const bw = Math.min(24, Math.max(4, slot * 0.62));
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  // etiketler çakışmasın: en uzun etiketin genişliğine göre seyrelt
  const labelW = Math.max(...data.map((d) => d.label.length)) * 6.5 + 6;
  const every = slot > 0 && slot < labelW ? Math.ceil(labelW / slot) : 1;

  const bar = (x: number, v: number) => {
    const top = y(v);
    const h = PAD.t + ih - top;
    if (h <= 0) return '';
    const r = Math.min(4, h, bw / 2);
    // üstte 4px yuvarlak uç, tabanda düz
    return `M${x},${PAD.t + ih}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${PAD.t + ih}Z`;
  };

  return (
    <figure className="chart" aria-label={`${valueName} grafiği`}>
      <Readout p={data[sel]} format={format} />
      <div ref={ref} className="chart-box">
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-hidden="true">
            {[0, max / 2, max].map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={width - right} y1={y(t)} y2={y(t)} className="grid" />
                <text x={PAD.l - 6} y={y(t) + 4} className="tick" textAnchor="end">
                  {compact(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = PAD.l + i * slot + (slot - bw) / 2;
              return (
                <g key={i} className={i === sel ? 'sel' : ''}>
                  {d.value !== undefined && d.value > 0 && <path d={bar(x, d.value)} fill={color} opacity={i === sel ? 1 : 0.72} />}
                  {i % every === (data.length - 1) % every && (
                    <text x={PAD.l + i * slot + slot / 2} y={height - 6} className={`tick ${i === sel ? 'on' : ''}`} textAnchor="middle">
                      {d.label}
                    </text>
                  )}
                  {/* dokunma alanı: sütundan geniş */}
                  <rect x={PAD.l + i * slot} y={PAD.t} width={slot} height={ih + PAD.b} fill="transparent" onPointerDown={() => setSel(i)} onPointerEnter={() => setSel(i)} />
                </g>
              );
            })}
            {hasGoal && (
              <g className="goal">
                <line x1={PAD.l} x2={width - right} y1={y(goal!)} y2={y(goal!)} />
                <text x={width - right + 4} y={y(goal!) - 3} textAnchor="start">
                  {goalLabel}
                </text>
                <text x={width - right + 4} y={y(goal!) + 10} textAnchor="start" className="goal-num">
                  {compact(goal!)}
                </text>
              </g>
            )}
          </svg>
        )}
      </div>
      <ValuesTable data={data} format={format} valueName={valueName} />
    </figure>
  );
}

/** Çizgi grafiği (kilo): sıfırdan başlamaz, değer aralığına göre */
export function LineChart({ data, color, format, goal, goalLabel = 'Hedef', height = 160, valueName }: ChartBase) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const pts = data.filter((d) => d.value !== undefined) as (Point & { value: number })[];
  const [sel, setSel] = useState(pts.length - 1);
  useEffect(() => setSel(pts.length - 1), [pts.length]);

  if (!pts.length) return null;
  const vals = pts.map((p) => p.value);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  // hedef yakınsa (aralığın 3 kg ötesine kadar) eksene dahil et
  const showGoal = goal !== undefined && goal > 0 && goal >= lo - 3 && goal <= hi + 3;
  if (showGoal) {
    lo = Math.min(lo, goal!);
    hi = Math.max(hi, goal!);
  }
  const span = Math.max(1, hi - lo);
  lo = Math.floor(lo - span * 0.15);
  hi = Math.ceil(hi + span * 0.15);
  const iw = Math.max(0, width - PAD.l - PAD.r - 6);
  const ih = height - PAD.t - PAD.b;
  const n = data.length;
  const xi = (i: number) => PAD.l + 6 + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => PAD.t + ih - ((v - lo) / (hi - lo)) * ih;
  const idx = data.map((d, i) => (d.value !== undefined ? i : -1)).filter((i) => i >= 0);
  const line = idx.map((i, k) => `${k ? 'L' : 'M'}${xi(i)},${y(data[i]!.value!)}`).join('');
  const area = idx.length > 1 ? `${line}L${xi(idx[idx.length - 1]!)},${PAD.t + ih}L${xi(idx[0]!)},${PAD.t + ih}Z` : '';
  const ticks = [lo, (lo + hi) / 2, hi];
  const every = Math.ceil(n / 6);
  const selIdx = idx[sel] ?? idx[idx.length - 1]!;

  return (
    <figure className="chart" aria-label={`${valueName} grafiği`}>
      <Readout p={data[selIdx]} format={format} />
      <div ref={ref} className="chart-box">
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} className="grid" />
                <text x={PAD.l - 6} y={y(t) + 4} className="tick" textAnchor="end">
                  {compact(Math.round(t * 10) / 10)}
                </text>
              </g>
            ))}
            {data.map((d, i) =>
              i % every === (n - 1) % every ? (
                <text key={i} x={xi(i)} y={height - 6} className="tick" textAnchor="middle">
                  {d.label}
                </text>
              ) : null,
            )}
            {showGoal && (
              <g className="goal">
                <line x1={PAD.l} x2={width - PAD.r} y1={y(goal!)} y2={y(goal!)} />
                <text x={width - PAD.r} y={y(goal!) - 5} textAnchor="end">
                  {goalLabel} {format(goal!)}
                </text>
              </g>
            )}
            {area && <path d={area} fill={color} opacity={0.1} />}
            <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {idx.length < 20 &&
              idx.map((i) => <circle key={i} cx={xi(i)} cy={y(data[i]!.value!)} r={2.5} fill={color} />)}
            <circle cx={xi(selIdx)} cy={y(data[selIdx]!.value!)} r={5} fill={color} className="ring" />
            {idx.map((i, k) => {
              const left = k ? (xi(idx[k - 1]!) + xi(i)) / 2 : PAD.l;
              const right = k < idx.length - 1 ? (xi(i) + xi(idx[k + 1]!)) / 2 : width - PAD.r;
              return (
                <rect key={i} x={left} y={PAD.t} width={right - left} height={ih + PAD.b} fill="transparent" onPointerDown={() => setSel(k)} onPointerEnter={() => setSel(k)} />
              );
            })}
          </svg>
        )}
      </div>
      <ValuesTable data={pts} format={format} valueName={valueName} />
    </figure>
  );
}

/** Yatay çubuklar (bölge dağılımı) */
export function HBars({ rows, color, format }: { rows: { label: ReactNode; value: number; key: string }[]; color: string; format: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div key={r.key} className="hbar">
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track">
            {r.value > 0 && <i style={{ width: `${(r.value / max) * 100}%`, background: color }} />}
          </span>
          <span className="hbar-val">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
