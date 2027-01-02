import type { ContentItem } from './tmdb';

/** Ratings from a handful of votes mean little, so "Top Rated" lists those titles last. */
const MIN_VOTES = 20;

const score = (item: ContentItem) => ((item.voteCount ?? 0) >= MIN_VOTES ? 10 : 0) + Number(item.rating);

/** Orders search results. Anything but the sorts below keeps TMDB's best-match order. */
export function order(items: ContentItem[], sortBy?: string): ContentItem[] {
  const sorted = [...items];
  switch (sortBy) {
    case 'top_rated':
      return sorted.sort((a, b) => score(b) - score(a));
    case 'newest':
      return sorted.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    case 'oldest':
      // Undated titles go last here too.
      return sorted.sort((a, b) => (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999'));
    case 'most_reviewed':
      return sorted.sort((a, b) => (b.voteCount ?? 0) - (a.voteCount ?? 0));
    default:
      return sorted;
  }
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** True when every typed word appears in the text. Ignores case, accents and punctuation. */
export function matches(text: string, query: string): boolean {
  const words = plain(query).split(' ').filter(Boolean);
  const haystack = plain(text);
  return words.every((word) => haystack.includes(word));
}
