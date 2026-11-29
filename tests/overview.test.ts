import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { History } from '../components/overview';
import seed from '../data/seed.json';

test('server-rendered history markers include their full SVG titles', () => {
  const base = seed.history[0];
  const measures = { ...base.measures, complete_code: 0 };
  const points = [
    {
      ...base,
      id: 'older',
      report_at: '2026-01-02T01:04:00Z',
      measures: { ...measures, total_code: 100_000, matched_code: 50_000 },
    },
    {
      ...base,
      id: 'newer',
      report_at: '2026-01-03T01:04:00Z',
      measures: { ...measures, total_code: 200_000, matched_code: 199_999 },
    },
  ];
  const html = renderToString(createElement(History, { points }));

  const titles = [...html.matchAll(/<title>([^<]*)<\/title>/g)].map(match => match[1]);
  assert.deepEqual(titles, [
    'Jan 2, 2026, 1:04 AM UTC · 50.00%',
    'Jan 3, 2026, 1:04 AM UTC · &lt;100% · Totals changed',
  ]);
});
