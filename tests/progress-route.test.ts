import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../app/api/progress/route';
import seed from '../data/seed.json';
import { dashboardFeedUrl, parseDashboardFeed } from '../lib/dashboard';

function setFixtureUrl(t: TestContext) {
  const previousUrl = process.env.PROGRESS_DATA_URL;
  process.env.PROGRESS_DATA_URL = 'https://fixture.invalid/progress.json';
  t.after(() => {
    if (previousUrl === undefined) delete process.env.PROGRESS_DATA_URL;
    else process.env.PROGRESS_DATA_URL = previousUrl;
  });
}

test('polling reuses an unchanged feed and detects report and source changes', async t => {
  let dataset = seed;
  const publishedResponse = () => Response.json(dataset);
  let upstreamResponse = publishedResponse;
  setFixtureUrl(t);
  t.mock.method(globalThis, 'fetch', async () => upstreamResponse());

  function poll(tag?: string) {
    return GET(new Request('http://localhost/api/progress', {
      headers: tag ? { 'If-None-Match': tag } : {},
    }));
  }

  const first = await poll();
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('Cache-Control'), 'private, no-cache');
  assert.equal((await first.json()).source, 'published');
  const tag = first.headers.get('ETag');
  assert.ok(tag);

  const unchanged = await poll(`"older", ${tag}`);
  assert.equal(unchanged.status, 304);
  assert.equal(unchanged.headers.get('ETag'), tag);
  assert.equal(unchanged.headers.get('Cache-Control'), 'private, no-cache');
  assert.equal(await unchanged.text(), '');

  dataset = { ...seed, latest: { ...seed.latest, generated_at: '2026-11-26T00:00:00Z' } };
  const updated = await poll(tag);
  assert.equal(updated.status, 200);
  const updatedTag = updated.headers.get('ETag');
  assert.ok(updatedTag && updatedTag !== tag);
  assert.equal((await updated.json()).data.latest.generated_at, dataset.latest.generated_at);

  upstreamResponse = () => new Response(null, { status: 503 });
  const fallback = await poll(updatedTag);
  assert.equal(fallback.status, 200);
  const fallbackTag = fallback.headers.get('ETag');
  assert.ok(fallbackTag && fallbackTag !== updatedTag);
  assert.equal((await fallback.json()).source, 'bundled');

  const invalidReports = [
    ['unsupported schema version', () => Response.json({ ...dataset, schema_version: 2 })],
    ['impossible matching totals', () => Response.json({
      ...dataset,
      latest: {
        ...dataset.latest,
        measures: { ...dataset.latest.measures, matched_code: dataset.latest.measures.total_code + 1 },
      },
    })],
    ['conflicting figures for the latest report in history', () => Response.json({
      ...dataset,
      history: dataset.history.map(point => point.id === dataset.latest.id ? {
        ...point,
        measures: { ...point.measures, matched_code: point.measures.matched_code - 1 },
      } : point),
    })],
    ['malformed JSON', () => new Response('{', { headers: { 'Content-Type': 'application/json' } })],
  ] as const;
  for (const [name, respond] of invalidReports) {
    await t.test(`an upstream 200 with ${name} returns the bundled snapshot`, async () => {
      upstreamResponse = respond;
      const rejected = await poll(updatedTag);
      assert.equal(rejected.status, 200);
      assert.equal(rejected.headers.get('ETag'), fallbackTag);
      const feed = await rejected.json();
      assert.equal(feed.source, 'bundled');
      assert.match(feed.warning, /saved snapshot/);
      assert.deepEqual(feed.data, seed);
    });
  }

  upstreamResponse = publishedResponse;
  dataset = seed;
  const recovered = await poll(fallbackTag);
  assert.equal(recovered.status, 200);
  assert.equal(recovered.headers.get('ETag'), tag);
});

test('dashboard polls return just the data each view needs', async t => {
  let dataset = seed;
  setFixtureUrl(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json(dataset));
  const origin = 'http://localhost';
  const unit = seed.latest.units.find(u => u.functions.length > 30)!;
  const views = [
    [{ view: 'overview' }, { units: seed.latest.units, history: seed.history }],
    [{ view: 'units' }, { units: seed.latest.units.map(({ name, category, complete, measures }) => ({ name, category, complete, measures })) }],
    [{ view: 'candidates' }, { candidates: seed.latest.candidates, unitNames: seed.latest.units.map(u => u.name) }],
    [{ view: 'unit', name: unit.name }, { unit }],
    [{ view: 'unit', name: 'missing / + & unit' }, { unit: null }],
  ] as const;
  const { units, candidates, ...report } = seed.latest;

  for (const [selection, expected] of views) {
    const url = origin + dashboardFeedUrl(selection);
    const response = await GET(new Request(url));
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.deepEqual(payload, { report, source: 'published', warning: null, view: selection.view, ...expected });
    assert.deepEqual(parseDashboardFeed(payload, selection), payload);
    const tag = response.headers.get('ETag');
    assert.ok(tag);
    const unchanged = await GET(new Request(url, { headers: { 'If-None-Match': tag } }));
    assert.equal(unchanged.status, 304);
  }

  for (const query of ['view=unknown', 'view=unit']) {
    assert.equal((await GET(new Request(origin + '/api/progress?' + query))).status, 400);
  }

  dataset = { ...seed, schema_version: 2 };
  const fallback = await GET(new Request(origin + '/api/progress?view=candidates'));
  assert.deepEqual(await fallback.json(), {
    report, source: 'bundled', warning: 'Live build stats are unavailable. Showing a saved snapshot.',
    view: 'candidates', candidates, unitNames: units.map(u => u.name),
  });
});
