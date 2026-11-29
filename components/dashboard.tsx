import { notFound } from 'next/navigation';
import { dashboardFeedUrl, projectFeed, type DashboardSelection } from '@/lib/dashboard';
import { getProgress } from '@/lib/progress';
import { FeedProvider } from './feed';

export async function Dashboard({ selection, children }: {
  selection: DashboardSelection;
  children: React.ReactNode;
}) {
  const feed = projectFeed(await getProgress(), selection);
  if (feed.view === 'unit' && feed.unit === null) notFound();
  return <FeedProvider key={dashboardFeedUrl(selection)} initial={feed} selection={selection}>{children}</FeedProvider>;
}
