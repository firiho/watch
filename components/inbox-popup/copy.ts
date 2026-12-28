import type { InboxItem } from '@/lib/inbox';

/* Wording and the bell's wiggle, shared by the phone bell and the desktop button. */

/** The swing a bell gives when something new lands. */
export const WIGGLE: Keyframe[] = [
  { transform: 'rotate(0deg)' },
  { transform: 'rotate(16deg)', offset: 0.14 },
  { transform: 'rotate(-13deg)', offset: 0.3 },
  { transform: 'rotate(9deg)', offset: 0.46 },
  { transform: 'rotate(-6deg)', offset: 0.62 },
  { transform: 'rotate(3deg)', offset: 0.8 },
  { transform: 'rotate(0deg)' },
];

/** What a screen reader hears when items arrive while the app is open. */
export function announcementFor(fresh: readonly InboxItem[]): string {
  if (fresh.length > 1) return `${fresh.length} new notifications`;
  const item = fresh[0];
  if (item.type === 'tv') return `New episode: ${item.name}, season ${item.season} episode ${item.episode}`;
  return `${item.milestone === 'theaters' ? 'Now in theaters' : 'Out now in HD'}: ${item.name}`;
}

export function describe(item: InboxItem) {
  if (item.type === 'tv') {
    return {
      kicker: 'New episode',
      episode: `S${item.season}·E${item.episode}`,
      body: 'just dropped — have you watched it?',
    };
  }
  return {
    kicker: item.milestone === 'theaters' ? 'Now in theaters' : 'Out now in HD',
    episode: null,
    body: item.milestone === 'theaters' ? 'is now showing in theaters.' : 'is now available to stream in HD.',
  };
}
