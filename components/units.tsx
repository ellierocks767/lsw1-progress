'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useFeed } from './feed';
import { PaginatedTable } from './paginated-table';
import { Bar } from './overview';
import { categoryName, compareUnits, format, formatPercent, formatSimilarity, kib, percent, unitCountBadge, unitHref, unlistedUnitsNote } from '@/lib/stats';
export function UnitTable() {
  const { report, units: all } = useFeed('units');const [search,setSearch]=useState(''),[category,setCategory]=useState('all'),[sort,setSort]=useState('remaining');
  const units=all.filter(u=>u.name.toLowerCase().includes(search.toLowerCase())&&(category==='all'||u.category===category)).sort((a,b)=>compareUnits(sort,a,b));
  const omitted = unlistedUnitsNote(all.length, report.measures.total_units);
  return <><div className="page-heading"><div><h1>Units</h1><p>Coverage and remaining work by translation unit.{omitted && <> {omitted}</>}</p></div><span className="badge">{unitCountBadge(units.length, all.length, report.measures.total_units)}</span></div><section className="panel"><div className="controls"><label>Find a unit<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name or path" /></label><label>Subsystem<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All subsystems</option>{[...new Set(all.map(u=>u.category))].sort().map(c=><option key={c} value={c}>{categoryName(c)}</option>)}</select></label><label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="remaining">Bytes remaining</option><option value="functions">Functions remaining</option><option value="coverage">Code coverage</option><option value="name">Name</option></select></label></div>
    <PaginatedTable label="Unit comparison" rows={units} filterKey={JSON.stringify([search, category, sort])}
      header={<thead><tr><th scope="col">Unit</th><th scope="col" className="num">Matched code</th><th scope="col" className="num">Remaining code</th><th scope="col" className="num">Functions matched</th><th scope="col" className="num">Coverage</th><th scope="col">Status</th></tr></thead>}
      renderRow={u => <tr key={u.name}><th scope="row"><Link className="mono" href={unitHref(u.name)}>{u.name}</Link><small className="block">{categoryName(u.category)}</small></th><td className="num">{kib(u.measures.matched_code)}</td><td className="num">{kib(u.measures.total_code-u.measures.matched_code)}</td><td className="num">{format(u.measures.matched_functions)} / {format(u.measures.total_functions)}</td><td className="num coverage-cell">
    {u.measures.total_code === 0 ? 'No code' : <>{formatPercent(percent(u.measures.matched_code,u.measures.total_code),1)}<Bar value={percent(u.measures.matched_code,u.measures.total_code)} /></>}
  </td><td><span className={u.complete?'good':'muted'}>{u.complete?'Complete':'In progress'}</span></td></tr>} />
    {!units.length&&<p className="empty">No units match these filters.</p>}</section></>;
}
export function UnitDetail() {
  const { unit: u } = useFeed('unit'),[search,setSearch]=useState(''),[status,setStatus]=useState('all');
  if(!u)return <div className="empty">This unit is not in the current report. <Link href="/units">Browse units</Link></div>;
  const { name } = u;
  const m=u.measures, functions=u.functions.filter(f=>f.name.toLowerCase().includes(search.toLowerCase())&&(status==='all'||(status==='matched'?f.similarity===100:f.similarity<100)));
  const codeDetail = m.total_code === 0 ? 'No code in this unit' : `${formatPercent(percent(m.matched_code,m.total_code),1)} of ${kib(m.total_code)}`;
  return <><Link className="back" href="/units">← All units</Link><div className="page-heading"><div><h1 className="unit-title">{name}</h1><p>{categoryName(u.category)} · {u.complete?'Complete in the build report':'Unit is not marked complete'}</p></div></div><div className="metrics three">{[['Code matched',kib(m.matched_code),codeDetail],['Functions matched',format(m.matched_functions),`${format(m.total_functions-m.matched_functions)} remaining`],['Code remaining',kib(m.total_code-m.matched_code),'Sections and relocations also gate promotion']].map(([l,v,d])=><section className="metric" key={l}><h2>{l}</h2><strong>{v}</strong><small>{d}</small></section>)}</div><section className="panel"><h2>Functions</h2><div className="controls"><label>Find a function<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Function name" /></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All functions</option><option value="matched">Objdiff matched</option><option value="remaining">Remaining</option></select></label></div><p className="note">Similarity is the objdiff score, not strict-verifier evidence. A zero can mean no candidate was compiled.</p>
    <PaginatedTable label="Function scores" rows={functions} filterKey={JSON.stringify([name, search, status])}
      header={<thead><tr><th scope="col">Function</th><th scope="col" className="num">Size</th><th scope="col" className="num">Similarity</th><th scope="col">Status</th></tr></thead>}
      renderRow={f => <tr key={f.name}><th scope="row" className="mono">{f.name}</th><td className="num">{format(f.size)} B</td><td className="num">{formatSimilarity(f.similarity)}</td><td className={f.similarity===100?'good':'muted'}>{f.similarity===100?'Objdiff matched':'Remaining'}</td></tr>} />
    {!functions.length&&<p className="empty">No functions match these filters.</p>}</section></>;
}
