'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import MovieCard from '@/components/movie-card/movie-card';
import FilterChips, { type ChipField } from '@/components/filter-bar/filter-chips';
import { GENRES, split } from '@/lib/genres';
import { haptic } from '@/lib/haptics';
import { order } from '@/lib/narrow';
import type { ContentItem } from '@/lib/tmdb';
import styles from '../collections.module.css';

interface ResultsProps {
  query: string;
  items: ContentItem[];
  /** TMDB has more matches than the ones given here. */
  more: boolean;
}

const FILTER_KEYS = ['type', 'genre', 'decade', 'rating', 'sort'] as const;

/** Cards added each time the end of the grid comes near. */
const BATCH = 40;

const decadeOf = (item: ContentItem) => (/^\d{4}$/.test(item.year) ? `${item.year.slice(0, 3)}0` : '');

/**
 * Search results with filters. Every result is already here, so narrowing is instant; the
 * choices live in the URL so they survive a trip to another page and back.
 */
export default function Results({ query, items, more }: ResultsProps) {
  const params = useSearchParams();
  const type = params.get('type') ?? '';
  const genre = params.get('genre') ?? '';
  const decade = params.get('decade') ?? '';
  const rating = params.get('rating') ?? '';
  const sort = params.get('sort') ?? '';

  const shown = useMemo(
    () =>
      order(
        items.filter(
          (item) =>
            (!type || item.mediaType === type) &&
            (!genre || split(item.genreIds).includes(Number(genre))) &&
            (!decade || decadeOf(item) === decade) &&
            (!rating || Number(item.rating) >= Number(rating))
        ),
        sort
      ),
    [items, type, genre, decade, rating, sort]
  );

  // Only offer genres and decades that appear in these results.
  const [genres, decades] = useMemo(() => {
    const ids = new Set(items.flatMap((item) => split(item.genreIds)));
    return [
      GENRES.filter(({ id }) => ids.has(id)),
      [...new Set(items.map(decadeOf).filter(Boolean))].sort().reverse(),
    ];
  }, [items]);

  const fields: ChipField[] = [
    {
      key: 'type',
      name: 'Filter by type',
      value: type,
      options: [
        { value: '', label: 'Movies & TV' },
        { value: 'movie', label: 'Movies' },
        { value: 'tv', label: 'TV Shows' },
      ],
    },
    {
      key: 'genre',
      name: 'Filter by genre',
      value: genre,
      fallback: GENRES.find(({ id }) => String(id) === genre)?.name ?? 'Genre',
      options: [{ value: '', label: 'All Genres' }, ...genres.map(({ id, name }) => ({ value: String(id), label: name }))],
    },
    {
      key: 'decade',
      name: 'Filter by decade',
      value: decade,
      options: [{ value: '', label: 'Any Year' }, ...decades.map((value) => ({ value, label: `${value}s` }))],
    },
    {
      key: 'rating',
      name: 'Filter by rating',
      value: rating,
      options: [
        { value: '', label: 'Any Rating' },
        { value: '8', label: '8+ Rating' },
        { value: '7', label: '7+ Rating' },
        { value: '6', label: '6+ Rating' },
        { value: '5', label: '5+ Rating' },
      ],
    },
    {
      key: 'sort',
      name: 'Sort by',
      sort: true,
      value: sort,
      options: [
        { value: '', label: 'Best Match' },
        { value: 'top_rated', label: 'Top Rated' },
        { value: 'most_reviewed', label: 'Most Reviewed' },
        { value: 'newest', label: 'Newest' },
        { value: 'oldest', label: 'Oldest' },
      ],
    },
  ];

  const write = (change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(window.location.search);
    change(next);
    window.history.replaceState(null, '', `?${next.toString()}`);
  };

  const handleChange = (key: string, value: string) => {
    haptic('selection');
    write((next) => (value ? next.set(key, value) : next.delete(key)));
  };

  const handleReset = () => {
    haptic('light');
    write((next) => FILTER_KEYS.forEach((key) => next.delete(key)));
  };

  // Cards arrive in batches, so a big result set doesn't mount all at once.
  const filterKey = [type, genre, decade, rating, sort].join('|');
  const [batch, setBatch] = useState({ key: filterKey, count: BATCH });
  const count = batch.key === filterKey ? batch.count : BATCH;
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || count >= shown.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setBatch({ key: filterKey, count: count + BATCH });
      },
      { rootMargin: '0px 0px 1400px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [count, filterKey, shown.length]);

  const filtered = shown.length !== items.length;

  return (
    <>
      <div className={styles.resultFilters}>
        <FilterChips fields={fields} onChange={handleChange} onReset={handleReset} />
      </div>

      <div className={styles.resultsMeta}>
        <span className={styles.resultsLabel} role="status">
          {!filtered && more && 'Top '}
          <span className={styles.resultsCount}>{shown.length}</span>
          {filtered && ` of ${items.length}`} result{(filtered ? items.length : shown.length) !== 1 ? 's' : ''} for{' '}
          <span className={styles.resultsQuery}>&ldquo;{query}&rdquo;</span>
        </span>
        <div className={styles.resultsDivider} />
      </div>

      {shown.length === 0 ? (
        <div className={styles.emptyState}>
          <h2 className={styles.emptyTitle}>No matches for these filters</h2>
          <p className={styles.emptyText}>Loosen one of them, or start over.</p>
          <button type="button" className={styles.emptyAction} onClick={handleReset}>
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <div className={styles.grid}>
            {shown.slice(0, count).map((item, index) => (
              <MovieCard key={`${item.mediaType}-${item.id}`} {...item} eager={index < 6} />
            ))}
          </div>
          <div ref={sentinelRef} aria-hidden="true" />
        </>
      )}
    </>
  );
}
