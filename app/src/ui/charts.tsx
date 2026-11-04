/**
 * Small charts for Reports, drawn as SVG at the real pixel width (so text stays readable on phones).
 * One series per chart in the gym's yellow; the period still running is lighter and marked "so far".
 * Every bar and point has a tooltip on hover and keyboard focus; the numbers are also in a table.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface Point {
  label: string;
  long: string;
  value: number;
  current?: boolean;
  /** Extra line in the tooltip, e.g. "18 payments". */
  note?: string;
}

const AXIS_W = 46;
const BOTTOM = 22;
const TOP = 22;

function useWidth<T extends HTMLElement>(): [preact.RefObject<T | null>, number] {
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

/** Rounded axis steps: 0, 5K, 10K… */
function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) out.push(v);
  if (out[out.length - 1]! < max) out.push(out[out.length - 1]! + step);
  return out;
}

/** ₹0, ₹500, ₹12K, ₹1.2L (lakh), for axis ticks and labels on bars. */
export function compactRupees(v: number): string {
  if (v >= 100000) return `₹${(v / 100000).toFixed(v % 100000 === 0 ? 0 : 1)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(v % 1000 === 0 || v >= 10000 ? 0 : 1)}K`;
  return `₹${Math.round(v)}`;
}

function Tip({ x, y, width, children }: { x: number; y: number; width: number; children: ComponentChildren }) {
  const left = Math.max(70, Math.min(width - 70, x));
  return (
    <div class="chart__tip" style={{ left: `${left}px`, top: `${y}px` }} role="status">
      {children}
    </div>
  );
}

export function ColumnChart(props: { data: Point[]; height?: number; label: string; format: (v: number) => string; average?: boolean }) {
  const { data, height = 200, format } = props;
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const t = ticks(max);
  const top = t[t.length - 1]!;
  const plotW = Math.max(0, width - AXIS_W);
  const plotH = height - TOP - BOTTOM;
  const slot = data.length ? plotW / data.length : 0;
  const barW = Math.max(4, Math.min(24, slot * 0.62));
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const done = data.filter((d) => !d.current);
  const avg = props.average && done.length > 1 ? done.reduce((s, d) => s + d.value, 0) / done.length : null;
  const peak = data.reduce((best, d, i) => (d.value > (data[best]?.value ?? -1) ? i : best), 0);
  const every = slot >= 30 ? 1 : slot >= 16 ? 2 : 3;

  return (
    <div class="chart" ref={ref} onMouseLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={props.label}>
          {t.map((v) => (
            <g>
              <line x1={AXIS_W} x2={width} y1={y(v)} y2={y(v)} class="chart__grid" />
              <text x={AXIS_W - 8} y={y(v) + 4} class="chart__tick" text-anchor="end">
                {compactRupees(v)}
              </text>
            </g>
          ))}
          {avg !== null && (
            <g>
              <line x1={AXIS_W} x2={width} y1={y(avg)} y2={y(avg)} class="chart__avg" />
              <text x={AXIS_W + 4} y={y(avg) - 5} class="chart__avg-label">
                average {compactRupees(avg)}
              </text>
            </g>
          )}
          {data.map((d, i) => {
            const cx = AXIS_W + slot * i + slot / 2;
            const h = Math.max(d.value > 0 ? 2 : 0, (d.value / top) * plotH);
            const x0 = cx - barW / 2;
            const y0 = TOP + plotH - h;
            const r = Math.min(4, h, barW / 2);
            const path = h > 0 ? `M${x0},${TOP + plotH} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + barW - r} Q${x0 + barW},${y0} ${x0 + barW},${y0 + r} V${TOP + plotH} Z` : '';
            const showValue = (i === peak || d.current) && d.value > 0;
            return (
              <g
                class={`chart__col${active === i ? ' chart__col--on' : ''}`}
                role="img"
                tabIndex={0}
                aria-label={`${d.long}: ${format(d.value)}${d.current ? ' so far' : ''}${d.note ? `, ${d.note}` : ''}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
              >
                <rect x={AXIS_W + slot * i} y={TOP} width={slot} height={plotH} fill="transparent" />
                {path && <path d={path} class={d.current ? 'chart__bar chart__bar--current' : 'chart__bar'} />}
                {showValue && (
                  <text x={cx} y={y0 - 6} class="chart__value" text-anchor="middle">
                    {compactRupees(d.value)}
                  </text>
                )}
                {(i % every === 0 || i === data.length - 1) && (
                  <text x={cx} y={height - 6} class="chart__label" text-anchor="middle">
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={AXIS_W} x2={width} y1={TOP + plotH} y2={TOP + plotH} class="chart__base" />
        </svg>
      )}
      {active !== null && data[active] && (
        <Tip x={AXIS_W + slot * active + slot / 2} y={Math.max(0, y(data[active]!.value) - 8)} width={width}>
          <strong class="num">{format(data[active]!.value)}</strong>
          <span>
            {data[active]!.long}
            {data[active]!.current ? ', so far' : ''}
          </span>
          {data[active]!.note && <span>{data[active]!.note}</span>}
        </Tip>
      )}
    </div>
  );
}

export function LineChart(props: { data: Point[]; height?: number; label: string; format: (v: number) => string; unit: (v: number) => string }) {
  const { data, height = 180, format } = props;
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const t = ticks(max);
  const top = t[t.length - 1]!;
  const plotW = Math.max(0, width - AXIS_W - 28);
  const plotH = height - TOP - BOTTOM;
  const x = (i: number) => AXIS_W + (data.length > 1 ? (plotW * i) / (data.length - 1) : plotW / 2);
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(' ');
  const area = data.length ? `${line} L${x(data.length - 1)},${TOP + plotH} L${x(0)},${TOP + plotH} Z` : '';
  const last = data.length - 1;
  const every = plotW / Math.max(1, data.length) >= 30 ? 1 : 2;
  const pick = (clientX: number, el: SVGSVGElement) => {
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    for (let i = 0; i < data.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setActive(best);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') setActive((a) => Math.min(last, (a ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? last + 1) - 1));
    else return;
    e.preventDefault();
  };

  return (
    <div class="chart" ref={ref}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${props.label}. ${data.map((d) => `${d.long}: ${format(d.value)}`).join('; ')}`}
          tabIndex={0}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget as SVGSVGElement)}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive(last)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          {t.map((v) => (
            <g>
              <line x1={AXIS_W} x2={width} y1={y(v)} y2={y(v)} class="chart__grid" />
              <text x={AXIS_W - 8} y={y(v) + 4} class="chart__tick" text-anchor="end">
                {props.unit(v)}
              </text>
            </g>
          ))}
          <path d={area} class="chart__area" />
          <path d={line} class="chart__line" />
          {active !== null && <line x1={x(active)} x2={x(active)} y1={TOP} y2={TOP + plotH} class="chart__cross" />}
          {data.map((d, i) =>
            i === last || i === active ? <circle cx={x(i)} cy={y(d.value)} r={4} class="chart__dot" /> : null,
          )}
          {data[last] && (
            <text x={x(last) + 8} y={y(data[last]!.value) + 4} class="chart__value">
              {props.unit(data[last]!.value)}
            </text>
          )}
          {data.map((d, i) =>
            i % every === 0 || i === last ? (
              <text x={x(i)} y={height - 6} class="chart__label" text-anchor="middle">
                {d.label}
              </text>
            ) : null,
          )}
          <line x1={AXIS_W} x2={width} y1={TOP + plotH} y2={TOP + plotH} class="chart__base" />
        </svg>
      )}
      {active !== null && data[active] && (
        <Tip x={x(active)} y={Math.max(0, y(data[active]!.value) - 10)} width={width}>
          <strong class="num">{format(data[active]!.value)}</strong>
          <span>{data[active]!.long}</span>
          {data[active]!.note && <span>{data[active]!.note}</span>}
        </Tip>
      )}
    </div>
  );
}

/** Progress toward a goal: the filled part in yellow on a darker yellow track. */
export function Meter(props: { value: number; max: number; label: string; marker?: number }) {
  const share = props.max > 0 ? Math.min(1, props.value / props.max) : 0;
  const mark = props.marker !== undefined && props.max > 0 ? Math.min(1, props.marker / props.max) : null;
  return (
    <div class="meter" role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={props.max} aria-valuenow={Math.round(props.value)}>
      <span class="meter__fill" style={{ width: `${share * 100}%` }} />
      {mark !== null && <span class="meter__mark" style={{ left: `${mark * 100}%` }} aria-hidden="true" />}
    </div>
  );
}

/** Re-render once the chart's fonts are in, so measured labels line up. */
export function useFontsReady() {
  const [, set] = useState(0);
  useEffect(() => {
    void document.fonts?.ready.then(() => set((n) => n + 1));
  }, []);
}
