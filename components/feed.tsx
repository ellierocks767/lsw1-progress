'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { dashboardFeedUrl, parseDashboardFeed, type DashboardFeed, type DashboardSelection, type DashboardView } from '@/lib/dashboard';
import { mergeFeed, REFRESH_INTERVAL_MS, retainFeedOnError } from '@/lib/feed';
import { Freshness } from './shell';

const Context = createContext<DashboardFeed | null>(null);
export function FeedProvider({ initial, selection, children }: {
  initial: DashboardFeed;
  selection: DashboardSelection;
  children: React.ReactNode;
}) {
  const [feed, setFeed] = useState(initial);
  useEffect(() => {
    let alive = true;
    let inFlight = false;
    let lastChecked = Date.now();
    const controller = new AbortController();
    async function refresh() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      lastChecked = Date.now();
      try {
        const response = await fetch(dashboardFeedUrl(selection), { signal: controller.signal });
        if (!response.ok) throw new Error('Refresh failed');
        const next = parseDashboardFeed(await response.json(), selection);
        if (!alive) return;
        setFeed(previous => mergeFeed(previous, next));
      } catch {
        if (alive && !controller.signal.aborted) setFeed(retainFeedOnError);
      } finally {
        inFlight = false;
      }
    }
    function handleVisibilityChange() {
      if (!document.hidden && Date.now() - lastChecked >= REFRESH_INTERVAL_MS) {
        void refresh();
      }
    }
    const interval = setInterval(() => { void refresh(); }, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      alive = false;
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [selection]);
  return <Context value={feed}><Freshness feed={feed} />{children}</Context>;
}
export function useFeed<View extends DashboardView>(view: View) {
  const feed = useContext(Context);
  if (!feed || feed.view !== view) throw new Error('FeedProvider is missing or has the wrong dashboard view');
  return feed as Extract<DashboardFeed, { view: View }>;
}
