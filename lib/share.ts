import type { Metadata } from 'next';
import { getMovieDetails, getTVDetails, type ContentItem } from './tmdb';

/*
 * Shared links: /movie/[id] and /tv/[id]. The pages render Home with the detail
 * modal open on that title; this file holds what both routes share.
 */

export type Kind = 'movie' | 'tv';

/** A route's `[id]` segment as a TMDB id, or null when it isn't one. */
export function parse(raw: string): number | null {
  if (!/^\d{1,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

export const load = (type: Kind, id: number): Promise<ContentItem | null> =>
  type === 'movie' ? getMovieDetails(id) : getTVDetails(id);

/** TMDB URLs built from a null path end in "null": treat those as missing. */
const usable = (url?: string) => (url && !/(null|undefined)$/.test(url) ? url : null);

/** Title, description and preview image for a shared link. */
export async function meta(type: Kind, raw: string): Promise<Metadata> {
  const id = parse(raw);
  const item = id ? await load(type, id) : null;
  if (!item) return { title: 'Not found · Watch' };

  const year = /^\d{4}$/.test(item.year) ? ` (${item.year})` : '';
  const title = `${item.title}${year} · Watch`;
  const text = (item.description || '').replace(/\s+/g, ' ').trim();
  const description = text ? `${text.slice(0, 157)}${text.length > 157 ? '…' : ''}` : undefined;
  // A wide backdrop previews best; the poster is the fallback.
  const image = usable(item.backdrop)?.replace('/t/p/original/', '/t/p/w1280/') ?? usable(item.image);

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: type === 'movie' ? 'video.movie' : 'video.tv_show',
      siteName: 'Watch',
      images: image ? [image] : undefined,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}
