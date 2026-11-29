'use client';
import Link from 'next/link';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useFeed } from './feed';
import { TableScroll } from './table-scroll';
import {
  buildCodeMap,
  CODE_MAP_HEIGHT,
  CODE_MAP_ROW_HEIGHT,
  CODE_MAP_SHADES,
  CODE_MAP_WIDTH,
  findFunctionAtPoint,
  type CodeMapUnit,
} from '@/lib/code-map';
import { ariaPercent, categories, categoryName, change, codeCoverage, date, format, formatPercent, formatSimilarity, kib, percent, reportCoverage, unitHref } from '@/lib/stats';
import type { Dataset } from '@/lib/schema';

export function Bar({ value }: { value: number }) {
  return <div className="track"><div style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

function Meter({ label, value, detail, href }: { label: string; value: number | null; detail?: string; href?: string }) {
  return <div className="meter">
    <div className="row">{href ? <Link className="mono" href={href}>{label}</Link> : <span>{label}</span>}<span className="figure">{value === null ? 'None' : formatPercent(value,1)}</span></div>
    <Bar value={value ?? 0} />
    {detail && <p className="detail">{detail}</p>}
  </div>;
}

export function Overview() {
  const { data } = useFeed();
  const m = data.latest.measures;
  const since = change(data.history, m, data.latest.id);
  const top = data.latest.units
    .map(u => ({ u, left: u.measures.total_code - u.measures.matched_code }))
    .filter(x => x.left > 0)
    .sort((a, b) => b.left - a.left)
    .slice(0, 6);
  const trend = data.history.length >= 2;

  const code = percent(m.matched_code, m.total_code);

  return <>
    <div className="page-heading"><div><h1>Matching progress</h1><p>Objdiff results for the GameCube build of LEGO Star Wars: The Video Game (GL5E4F).</p></div></div>
    <section className="panel hero">
      <div className="stats">{[
        ['Code matched', formatPercent(code,2), `${kib(m.matched_code)} of ${kib(m.total_code)}`],
        ['Functions matched', `${format(m.matched_functions)} / ${format(m.total_functions)}`, 'Fully matching / total'],
        ['Code remaining', kib(m.total_code - m.matched_code), `Across ${format(m.total_functions - m.matched_functions)} unmatched functions`],
        ['Since previous report', since.value, since.detail],
      ].map(([label, value, detail]) => <div className="stat" key={label}><h2>{label}</h2><strong>{value}</strong><small>{detail}</small></div>)}</div>
      <div className="track big" role="progressbar" aria-label="Code matched" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ariaPercent(code)}><div style={{ width: `${Math.min(100, code)}%` }} /></div>
    </section>

    <div className="grid">
      <section className="panel">
        <h2>Code by subsystem</h2>
        {categories(data.latest.units).sort(([, a], [, b]) => percent(b.matched, b.total) - percent(a.matched, a.total)).map(([name, g]) => <Meter key={name} label={categoryName(name)} value={g.total === 0 ? null : percent(g.matched, g.total)}
          detail={`${kib(g.matched)} / ${kib(g.total)} · ${format(g.done)} / ${format(g.functions)} functions`} />)}
      </section>

      <section className="panel">
        <h2>Completion</h2>
        {[
          { label: 'Code in complete units', value: m.total_code === 0 ? null : percent(m.complete_code, m.total_code), detail: `${kib(m.complete_code)} / ${kib(m.total_code)}` },
          { label: 'Complete units', value: m.total_units === 0 ? null : percent(m.complete_units, m.total_units), detail: `${format(m.complete_units)} / ${format(m.total_units)}, including data-only units` },
          { label: 'Matched data', value: m.total_data === 0 ? null : percent(m.matched_data, m.total_data), detail: `${kib(m.matched_data)} / ${kib(m.total_data)}` },
        ].sort((a, b) => (b.value ?? -1) - (a.value ?? -1)).map(x => <Meter key={x.label} {...x} />)}
        <p className="caveat">Objdiff matches are not promotion. Promotion also needs matching sections, relocations and linked retail ranges.</p>
      </section>

      <section className="panel wide"><CodeMap units={data.latest.units} /></section>

      {trend && <section className="panel"><h2>Progress over time</h2><History points={data.history} /></section>}

      <section className={trend ? 'panel' : 'panel wide'}>
        <div className="row section-heading"><h2>Largest remaining units</h2><Link href="/units">All units →</Link></div>
        <div className="unit-list" style={{ '--rows': Math.ceil(top.length / 2) } as React.CSSProperties}>{top.map(({ u, left }) => <Meter key={u.name} label={u.name} href={unitHref(u.name)} value={percent(u.measures.matched_code, u.measures.total_code)}
          detail={`${kib(left)} left · ${format(u.measures.total_functions - u.measures.matched_functions)} functions`} />)}</div>
      </section>
    </div>
  </>;
}

export function History({ points }: { points: Dataset['history'] }) {
  const rows = reportCoverage(points);
  const start = Date.parse(points[0].report_at);
  const end = Date.parse(points.at(-1)!.report_at);
  const marks = rows.flatMap(({ point, coverage, totalsChanged }, index) => coverage === null ? [] : [{
    point, coverage, totalsChanged,
    x: start === end ? 50 : (Date.parse(point.report_at) - start) / (end - start) * 100,
    y: 100 - coverage,
    connected: index > 0 && !totalsChanged && rows[index - 1].coverage !== null,
  }]);
  const path = marks.map(({ x, y, connected }) => `${connected ? 'L' : 'M'} ${x} ${y}`).join(' ');
  const hasTotalsChange = rows.some(row => row.totalsChanged);
  const changedMarks = marks.filter(m => m.totalsChanged);
  const scale = [100, 50, 0];

  return <>
    {marks.length > 0 ? <>
      <div className="history-plot">
        <div className="history-scale detail" aria-hidden="true">{scale.map(v => <span key={v}>{v}%</span>)}</div>
        <svg className="history-chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
          aria-label="Matched code percentage by report date"
          aria-describedby={hasTotalsChange ? 'history-totals-note' : undefined}>
          {scale.map(v => <line key={v} x1="0" x2="100" y1={100 - v} y2={100 - v} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          {[...marks.filter(m => !m.totalsChanged), ...changedMarks].map(({ point, coverage, totalsChanged, x, y }) =>
            <line key={point.id} x1={x} x2={x} y1={y} y2={y} strokeLinecap="round" vectorEffect="non-scaling-stroke"
              stroke={totalsChanged ? 'var(--warning)' : 'var(--accent)'} strokeWidth={totalsChanged ? 8 : 5}>
              {/* React's server renderer requires a single string child for SVG titles. */}
              <title>{`${date(point.report_at)} · ${formatPercent(coverage, 2)}${totalsChanged ? ' · Totals changed' : ''}`}</title>
            </line>)}
        </svg>
      </div>
      <div className="row detail history-dates"><span>{date(points[0].report_at)}</span><span>{date(points.at(-1)!.report_at)}</span></div>
      {hasTotalsChange && <p className="note" id="history-totals-note">The line breaks when code or function totals change.
        {changedMarks.length > 0 && ' Larger gold dots mark changes on reports with code.'}</p>}
    </> : <p className="detail">No reports in this history contain code.</p>}
    <details>
      <summary>{format(points.length)} reports</summary>
      <TableScroll label="Report history">
        <thead><tr><th scope="col">Report</th><th scope="col" className="num">Code matched</th><th scope="col" className="num">Functions matched</th></tr></thead>
        <tbody>{[...rows].reverse().map(({ point, coverage, totalsChanged }) => <tr key={point.id}>
          <th scope="row" className="nowrap">
            <time dateTime={point.report_at}>{date(point.report_at)}</time>
            {totalsChanged && <small className="block">Totals changed</small>}
          </th>
          <td className="num">{coverage === null ? 'No code' : <>
            {formatPercent(coverage, 2)}<small className="block">{format(point.measures.matched_code)} / {format(point.measures.total_code)} B</small>
          </>}</td>
          <td className="num">{format(point.measures.matched_functions)} / {format(point.measures.total_functions)}</td>
        </tr>)}</tbody>
      </TableScroll>
    </details>
  </>;
}

/* Lays functions out in rows of a fixed byte width, in dataset order. The decomp exporter
   (tools/export_progress.py) lists units and functions by load address; the seed matches. */
function CodeMap({ units }: { units: Dataset['latest']['units'] }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hovered, setHovered] = useState<{ unit: string; tooltip: string | null } | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [lastFocused, setLastFocused] = useState<string | null>(null);
  const layout = useMemo(() => buildCodeMap(units), [units]);
  const unitsByName = useMemo(() => new Map(units.map(u => [u.name, u])), [units]);
  const mapUnitsByName = useMemo(() => new Map(layout.units.map(u => [u.name, u])), [layout]);
  const tabStop = lastFocused !== null && mapUnitsByName.has(lastFocused) ? lastFocused : layout.units[0]?.name;
  if (focused !== null && !mapUnitsByName.has(focused)) setFocused(null);

  function moveFocus(event: KeyboardEvent, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const lastIndex = layout.units.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = Math.max(0, index - 1); break;
      case 'ArrowRight': next = Math.min(lastIndex, index + 1); break;
      case 'Home': next = 0; break;
      case 'End': next = lastIndex; break;
      default: return;
    }
    event.preventDefault();
    if (next !== index) svgRef.current?.querySelectorAll<SVGAElement>('a')[next]?.focus();
  }

  function updateHover(mapUnit: CodeMapUnit, clientX: number, clientY: number) {
    const unit = unitsByName.get(mapUnit.name);
    const svg = svgRef.current;
    let tooltip: string | null = null;
    if (unit && svg) {
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const svgX = ((clientX - rect.left) / rect.width) * CODE_MAP_WIDTH;
        const svgY = ((clientY - rect.top) / rect.height) * CODE_MAP_HEIGHT;
        const fn = findFunctionAtPoint(unit, mapUnit, layout, svgX, svgY);
        if (fn) {
          tooltip = `${unit.name} · ${fn.name} · ${format(fn.size)} B · ${formatSimilarity(fn.similarity)}`;
        }
      }
    }
    setHovered(prev => (prev?.unit === mapUnit.name && prev.tooltip === tooltip ? prev : { unit: mapUnit.name, tooltip }));
  }

  const activeName = focused ?? hovered?.unit ?? null;
  const active = activeName ? unitsByName.get(activeName) : undefined;
  const activeMapUnit = activeName ? mapUnitsByName.get(activeName) : undefined;
  const m = active?.measures;

  return <>
    <div className="row section-heading"><h2>Code map</h2>
      <ul className="legend">{CODE_MAP_SHADES.map(s => <li key={s.label}><span style={{ background: s.color }} />{s.label}</li>)}</ul></div>
    <p className="map-readout" aria-live="polite">{active && m
      ? <><span className="mono">{active.name}</span> · {codeCoverage(m)} · {format(m.matched_functions)} / {format(m.total_functions)} functions{active.complete && <> · <span className="good">complete</span></>}</>
      : tabStop === undefined ? 'No functions with code in this report.' : 'Hover or focus a unit to see its progress.'}</p>
    {tabStop !== undefined && <p className="detail map-keyboard-hint" id="code-map-keys">Use the Left and Right arrow keys to move between units. Home and End jump to the first and last units.</p>}
    <svg ref={svgRef} className="code-map" viewBox={`0 0 ${CODE_MAP_WIDTH} ${CODE_MAP_HEIGHT}`} role={tabStop === undefined ? 'img' : 'toolbar'}
      aria-label="Functions by objdiff similarity, sized by code bytes" aria-describedby={tabStop === undefined ? undefined : 'code-map-keys'}>
      {layout.shadePaths.map(path => <path key={path.label} d={path.d} fill={path.color} pointerEvents="none" />)}
      {layout.dividersPath && <path className="map-dividers" d={layout.dividersPath} />}
      {layout.units.map((u, index) => <a key={u.name} href={unitHref(u.name)} aria-label={u.name}
        tabIndex={u.name === tabStop ? 0 : -1}
        onKeyDown={event => moveFocus(event, index)}
        onMouseEnter={e => updateHover(u, e.clientX, e.clientY)}
        onMouseMove={e => updateHover(u, e.clientX, e.clientY)}
        onMouseLeave={() => setHovered(prev => (prev?.unit === u.name ? null : prev))}
        onFocus={() => { setFocused(u.name); setLastFocused(u.name); }}
        onBlur={() => setFocused(prev => (prev === u.name ? null : prev))}>
        {hovered?.unit === u.name && hovered.tooltip && <title>{hovered.tooltip}</title>}
        {u.spans.map(span => <rect key={span.row} x={span.x1} y={span.y} width={span.width} height={CODE_MAP_ROW_HEIGHT} fill="transparent" />)}
        {u.labels.map(label => <text key={label.row} x={label.x} y={label.y}>{u.short}</text>)}
      </a>)}
      {activeMapUnit && <g className="map-outline">
        {activeMapUnit.spans.map(span => <rect key={span.row} x={span.x1} y={span.y} width={span.width} height={CODE_MAP_ROW_HEIGHT} />)}
      </g>}
    </svg>
    <p className="detail">Each block is a function, sized by its code bytes and coloured by objdiff similarity, in load-address order. Dark lines separate units, which are labelled where they fit.</p>
  </>;
}
