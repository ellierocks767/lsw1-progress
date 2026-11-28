import { createHash } from 'node:crypto';
import { projectFeed, type DashboardSelection } from '@/lib/dashboard';
import { getProgress } from '@/lib/progress';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const view = query.get('view');
  const unit = query.get('unit');
  let selection: DashboardSelection | undefined;
  if (view === 'overview' || view === 'units' || view === 'candidates') {
    selection = { view };
  } else if (view === 'unit' && unit !== null) {
    selection = { view, name: unit };
  } else if (view !== null) {
    return Response.json({ error: 'Invalid dashboard view' }, { status: 400 });
  }

  const feed = await getProgress();
  const body = JSON.stringify(selection ? projectFeed(feed, selection) : feed);
  const tag = `"${createHash('sha256').update(body).digest('hex')}"`;
  const headers = { 'Cache-Control': 'private, no-cache', ETag: `W/${tag}` };
  const validators = request.headers.get('If-None-Match')?.split(',');
  if (validators?.some(value => ['*', tag, headers.ETag].includes(value.trim()))) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { headers: { ...headers, 'Content-Type': 'application/json' } });
}
