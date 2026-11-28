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
