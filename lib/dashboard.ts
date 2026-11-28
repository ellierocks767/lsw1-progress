import { z } from 'zod';
import {
  reportPointSchema,
  reportSchema,
  sweepSchema,
  unitSchema,
  unitSummarySchema,
  type Feed,
} from './schema';

const metadata = z.object({
  source: z.enum(['bundled', 'published']),
  warning: z.string().nullable(),
  report: reportSchema,
});

const dashboardFeedSchema = z.discriminatedUnion('view', [
  metadata.extend({ view: z.literal('overview'), units: z.array(unitSchema), history: z.array(reportPointSchema) }),
  metadata.extend({ view: z.literal('units'), units: z.array(unitSummarySchema) }),
  metadata.extend({ view: z.literal('candidates'), candidates: sweepSchema, unitNames: z.array(z.string()) }),
  metadata.extend({ view: z.literal('unit'), unit: unitSchema.nullable() }),
]);

export type DashboardFeed = z.infer<typeof dashboardFeedSchema>;
export type DashboardView = DashboardFeed['view'];
export type DashboardSelection =
  | { view: Exclude<DashboardView, 'unit'> }
  | { view: 'unit'; name: string };

export function projectFeed({ data, source, warning }: Feed, selection: DashboardSelection): DashboardFeed {
  const { units, candidates, ...report } = data.latest;
  const base = { report, source, warning };
  switch (selection.view) {
    case 'overview':
      return { ...base, view: 'overview', units, history: data.history };
    case 'units':
      return {
        ...base,
        view: 'units',
        units: units.map(({ name, category, complete, measures }) => ({ name, category, complete, measures })),
      };
    case 'candidates':
      return { ...base, view: 'candidates', candidates, unitNames: units.map(unit => unit.name) };
    case 'unit':
      return { ...base, view: 'unit', unit: units.find(unit => unit.name === selection.name) ?? null };
  }
}

export function parseDashboardFeed(payload: unknown, selection: DashboardSelection): DashboardFeed {
  const feed = dashboardFeedSchema.parse(payload);
  if (feed.view !== selection.view ||
      (feed.view === 'unit' && selection.view === 'unit' && feed.unit && feed.unit.name !== selection.name)) {
    throw new Error('Progress response does not match the requested dashboard view');
  }
  return feed;
}

export function dashboardFeedUrl(selection: DashboardSelection): string {
  const query = new URLSearchParams({ view: selection.view });
  if (selection.view === 'unit') query.set('unit', selection.name);
  return `/api/progress?${query}`;
}
