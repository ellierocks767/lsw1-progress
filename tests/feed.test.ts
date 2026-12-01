import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../data/seed.json';
import { parseDashboardFeed, projectFeed } from '../lib/dashboard';
import { mergeFeed, REFRESH_WARNING, retainFeedOnError } from '../lib/feed';
import { datasetSchema, type Feed } from '../lib/schema';

const baseData = datasetSchema.parse(seed);
const newerData = datasetSchema.parse({
  ...seed,
  latest: { ...seed.latest, generated_at: '2026-11-26T12:00:00Z' },
});

const publishedFeed: Feed = { data: newerData, source: 'published', warning: null };
const bundledFeed: Feed = {
  data: baseData,
  source: 'bundled',
  warning: 'Live build stats are unavailable. Showing a saved snapshot.',
};

test('poll responses must match the requested view and unit', () => {
  const selection = { view: 'unit', name: baseData.latest.units[0].name } as const;
  const projected = projectFeed(publishedFeed, selection);
  assert.deepEqual(parseDashboardFeed(projected, selection), projected);
  assert.throws(() => parseDashboardFeed(projected, { view: 'overview' }), /requested dashboard view/);
  assert.throws(() => parseDashboardFeed(projected, { ...selection, name: 'wrong unit' }), /requested dashboard view/);
  assert.throws(() => parseDashboardFeed({ ...projected, source: 'unknown' }, selection));
  assert.throws(() => parseDashboardFeed(null, selection));
});

test('parseDashboardFeed validates projected payloads for every dashboard view', () => {
  const unitName = baseData.latest.units[0].name;
  const selections = [
    { view: 'overview' },
    { view: 'units' },
    { view: 'candidates' },
    { view: 'unit', name: unitName },
    { view: 'unit', name: 'missing/unit' },
  ] as const;

  for (const selection of selections) {
    const projected = projectFeed(publishedFeed, selection);
    assert.deepEqual(parseDashboardFeed(projected, selection), projected);
  }

  const overview = projectFeed(publishedFeed, { view: 'overview' });
  assert.equal(overview.view, 'overview');
  assert.throws(() => parseDashboardFeed({
    ...overview,
    report: { ...overview.report, revision: 'not-a-sha' },
  }, { view: 'overview' }), /Invalid dashboard progress response/);
  assert.throws(() => parseDashboardFeed({
    ...overview,
    report: { ...overview.report, build_url: 'http://github.com/a/b/actions/runs/1' },
  }, { view: 'overview' }), /Invalid dashboard progress response/);
  assert.throws(() => parseDashboardFeed({
    ...overview,
    report: { ...overview.report, report_at: 'yesterday' },
  }, { view: 'overview' }), /Invalid dashboard progress response/);
  assert.throws(() => parseDashboardFeed({
    ...overview,
    report: {
      ...overview.report,
      measures: { ...overview.report.measures, matched_code: overview.report.measures.total_code + 1 },
    },
  }, { view: 'overview' }), /Invalid dashboard progress response/);

  const unitFeed = projectFeed(publishedFeed, { view: 'unit', name: unitName });
  assert.equal(unitFeed.view, 'unit');
  const unit = unitFeed.unit;
  assert.ok(unit);
  assert.throws(() => parseDashboardFeed({
    ...unitFeed,
    unit: {
      ...unit,
      functions: [{ ...unit.functions[0], similarity: 100.5 }, ...unit.functions.slice(1)],
    },
  }, { view: 'unit', name: unitName }), /Invalid dashboard progress response/);

  const candidates = projectFeed(publishedFeed, { view: 'candidates' });
  assert.equal(candidates.view, 'candidates');
  const sweep = candidates.candidates;
  assert.ok(sweep);
  assert.deepEqual(
    parseDashboardFeed({ ...candidates, candidates: null }, { view: 'candidates' }),
    { ...candidates, candidates: null },
  );
  assert.throws(() => parseDashboardFeed({
    ...candidates,
    candidates: { ...sweep, verdicts: { 'COMPILE-ERROR': -1 } },
  }, { view: 'candidates' }), /Invalid dashboard progress response/);
});

test('mergeFeed retains published data when a later refresh falls back to the bundled snapshot', () => {
  const merged = mergeFeed(publishedFeed, bundledFeed);
  assert.equal(merged.source, 'published');
  assert.equal(merged.data, publishedFeed.data);
  assert.equal(merged.warning, REFRESH_WARNING);
});

test('mergeFeed upgrades bundled data and clears stale warnings when published data arrives', () => {
  const upgraded = mergeFeed(bundledFeed, publishedFeed);
  assert.equal(upgraded.source, 'published');
  assert.equal(upgraded.data, publishedFeed.data);
  assert.equal(upgraded.warning, null);

  const warnedPublished = retainFeedOnError(publishedFeed);
  assert.equal(warnedPublished.data, publishedFeed.data);
  assert.equal(warnedPublished.source, 'published');
  assert.equal(warnedPublished.warning, REFRESH_WARNING);

  const recovered = mergeFeed(warnedPublished, publishedFeed);
  assert.equal(recovered.source, 'published');
  assert.equal(recovered.warning, null);
});
