import type { Genre } from './tmdb';

/**
 * One genre list for movies and TV. TMDB keeps two, and its TV list folds some movie
 * genres together ("Sci-Fi & Fantasy"); those are spelled out as their parts here, so
 * people pick "Science Fiction" once and it means the same thing everywhere.
 */
export const GENRES: Genre[] = [
  { id: 28, name: 'Action' },
  { id: 12, name: 'Adventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' },
  { id: 10751, name: 'Family' },
  { id: 14, name: 'Fantasy' },
  { id: 36, name: 'History' },
  { id: 27, name: 'Horror' },
  { id: 10762, name: 'Kids' },
  { id: 10402, name: 'Music' },
  { id: 9648, name: 'Mystery' },
  { id: 10763, name: 'News' },
  { id: 10764, name: 'Reality' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Science Fiction' },
  { id: 10766, name: 'Soap' },
  { id: 10767, name: 'Talk' },
  { id: 53, name: 'Thriller' },
  { id: 10770, name: 'TV Movie' },
  { id: 10752, name: 'War' },
  { id: 37, name: 'Western' },
];

/** TMDB's combined TV genres → the genres they stand for. */
const COMBOS: Record<number, number[]> = {
  10759: [28, 12], // Action & Adventure
  10765: [878, 14], // Sci-Fi & Fantasy
  10768: [10752], // War & Politics
};

const comboEntries = Object.entries(COMBOS).map(([id, parts]) => ({ id: Number(id), parts }));

/** A title's genres in terms of GENRES: combined TV genres count as each of their parts. */
export const split = (ids: number[] = []): number[] => [...new Set(ids.flatMap((id) => COMBOS[id] ?? [id]))];

/** Picked genres plus any combined TV genre that covers one of them, ready for TMDB. */
export const spread = (ids: number[]): number[] => [
  ...ids,
  ...comboEntries.filter(({ parts }) => parts.some((part) => ids.includes(part))).map(({ id }) => id),
];

/**
 * Every TMDB genre id to keep out of sight. Hiding one half of a combined TV genre hides
 * the whole of it, unless the other half is a favorite.
 */
export const block = (hidden: number[] = [], favorites: number[] = []): number[] => [
  ...hidden,
  ...comboEntries
    .filter(
      ({ parts }) =>
        parts.some((part) => hidden.includes(part)) &&
        !parts.some((part) => favorites.includes(part) && !hidden.includes(part))
    )
    .map(({ id }) => id),
];

/** Drops titles that carry a blocked genre. */
export const allowed = <T extends { genreIds?: number[] }>(items: T[], blocked: number[]): T[] =>
  blocked.length === 0 ? items : items.filter((item) => !item.genreIds?.some((id) => blocked.includes(id)));

/** Reads a comma-separated genre list from a query string. */
export const parse = (value: string | null): number[] =>
  (value ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
