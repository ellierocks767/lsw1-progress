import type { Feed } from './schema';

export const REFRESH_INTERVAL_MS = 60_000;
export const REFRESH_WARNING = 'Couldn’t check for newer stats. Showing the last ones loaded.';

type FeedStatus = Pick<Feed, 'source' | 'warning'>;

// A transient upstream failure should not replace good published data with an old seed.
export function mergeFeed<T extends FeedStatus>(previous: T, next: T): T {
  if (next.source !== 'published' && previous.source === 'published') {
    return retainFeedOnError(previous);
  }
  return next;
}

export function retainFeedOnError<T extends FeedStatus>(previous: T): T {
  return { ...previous, warning: REFRESH_WARNING };
}
