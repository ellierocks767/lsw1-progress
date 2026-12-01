import type { Dataset, Feed, Measures, Unit, UnitSummary } from './schema';

type ReportPoint = Dataset['history'][number];
type Report = Omit<Dataset['latest'], 'units' | 'candidates'>;
type Sweep = Dataset['latest']['candidates'];
type DashboardMetadata = {
  source: Feed['source'];
  warning: Feed['warning'];
  report: Report;
};

export type DashboardFeed =
  | (DashboardMetadata & { view: 'overview'; units: Unit[]; history: Dataset['history'] })
  | (DashboardMetadata & { view: 'units'; units: UnitSummary[] })
  | (DashboardMetadata & { view: 'candidates'; candidates: Sweep; unitNames: string[] })
  | (DashboardMetadata & { view: 'unit'; unit: Unit | null });

export type DashboardView = DashboardFeed['view'];
export type DashboardSelection =
  | { view: Exclude<DashboardView, 'unit'> }
  | { view: 'unit'; name: string };

const REVISION = /^[a-f0-9]{40}$/;
const BUILD_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isSimilarity = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
const isRevision = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && REVISION.test(value));
const isBuildUrl = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && BUILD_URL.test(value));
const isStamp = (value: unknown): value is string =>
  typeof value === 'string' && ISO_DATETIME.test(value) && !Number.isNaN(Date.parse(value));

function isMeasures(value: unknown): value is Measures {
  if (!isRecord(value)) return false;
  const {
    total_code, matched_code, complete_code,
    total_data, matched_data, total_functions,
    matched_functions, total_units, complete_units,
  } = value;
  return isCount(total_code) && isCount(matched_code) && isCount(complete_code) &&
    isCount(total_data) && isCount(matched_data) && isCount(total_functions) &&
    isCount(matched_functions) && isCount(total_units) && isCount(complete_units) &&
    matched_code <= total_code && complete_code <= total_code &&
    matched_functions <= total_functions && matched_data <= total_data &&
    complete_units <= total_units;
}

const isReportPoint = (value: unknown): value is ReportPoint =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  isRevision(value.revision) &&
  isStamp(value.report_at) &&
  isMeasures(value.measures);

const isReport = (value: unknown): value is Report =>
  isRecord(value) &&
  isStamp(value.generated_at) &&
  isBuildUrl(value.build_url) &&
  isReportPoint(value);

const isUnitFunction = (value: unknown): value is Unit['functions'][number] =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  isCount(value.size) &&
  isSimilarity(value.similarity);

const isUnitSummary = (value: unknown): value is UnitSummary =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  typeof value.category === 'string' &&
  typeof value.complete === 'boolean' &&
  isMeasures(value.measures);

const isUnit = (value: unknown): value is Unit =>
  isRecord(value) &&
  Array.isArray(value.functions) &&
  value.functions.every(isUnitFunction) &&
  isUnitSummary(value);

const isCandidate = (value: unknown): value is NonNullable<Sweep>['rows'][number] =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  typeof value.unit === 'string' &&
  isCount(value.size) &&
  isSimilarity(value.similarity);

function isSweep(value: unknown): value is Sweep {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  if (value.sweep_at !== null && !isStamp(value.sweep_at)) return false;
  if (!isRecord(value.verdicts) || !Object.values(value.verdicts).every(isCount)) return false;
  return Array.isArray(value.rows) && value.rows.every(isCandidate);
}

// Validate projected poll responses without pulling Zod into the client bundle.
function isDashboardFeed(value: unknown): value is DashboardFeed {
  if (!isRecord(value)) return false;
  if (value.source !== 'bundled' && value.source !== 'published') return false;
  if (value.warning !== null && typeof value.warning !== 'string') return false;
  if (!isReport(value.report)) return false;
  switch (value.view) {
    case 'overview':
      return Array.isArray(value.units) && value.units.every(isUnit) &&
        Array.isArray(value.history) && value.history.every(isReportPoint);
    case 'units':
      return Array.isArray(value.units) && value.units.every(isUnitSummary);
    case 'candidates':
      return isSweep(value.candidates) &&
        Array.isArray(value.unitNames) && value.unitNames.every(name => typeof name === 'string');
    case 'unit':
      return value.unit === null || isUnit(value.unit);
    default:
      return false;
  }
}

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
  if (!isDashboardFeed(payload)) {
    throw new Error('Invalid dashboard progress response');
  }
  if (payload.view !== selection.view ||
      (payload.view === 'unit' && selection.view === 'unit' && payload.unit && payload.unit.name !== selection.name)) {
    throw new Error('Progress response does not match the requested dashboard view');
  }
  return payload;
}

export function dashboardFeedUrl(selection: DashboardSelection): string {
  const query = new URLSearchParams({ view: selection.view });
  if (selection.view === 'unit') query.set('unit', selection.name);
  return `/api/progress?${query}`;
}
