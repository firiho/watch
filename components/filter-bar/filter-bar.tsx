'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Genre } from '@/lib/tmdb';
import { COUNTRIES } from '@/lib/countries';
import { haptic } from '@/lib/haptics';
import { useProfile } from '@/context/profile-context';
import FilterChips, { type ChipField } from './filter-chips';

interface FilterBarProps {
  genres: Genre[];
}

type FilterKey = 'genre' | 'year' | 'country' | 'sortBy';
type Filters = Record<FilterKey, string>;

const SORT_OPTIONS = [
  { value: 'popular', label: 'Popular' },
  { value: 'top_rated', label: 'Top Rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'most_reviewed', label: 'Most Reviewed' },
];

const DEFAULT_SORT = 'popular';
const FILTER_KEYS: FilterKey[] = ['genre', 'year', 'country', 'sortBy'];
const DEFAULTS: Filters = { genre: '', year: '', country: '', sortBy: DEFAULT_SORT };

const FilterBar = ({ genres }: FilterBarProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { blocked } = useProfile();
  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<FilterKey | 'reset' | null>(null);

  const committed: Filters = {
    genre: searchParams.get('genre') || '',
    year: searchParams.get('year') || '',
    country: searchParams.get('country') || '',
    sortBy: searchParams.get('sortBy') || DEFAULT_SORT,
  };

  // The URL only updates once the navigation commits; show the new choice
  // immediately instead of snapping the chip back to the old value meanwhile.
  const [filters, setOptimisticFilters] = useOptimistic(committed, (state: Filters, patch: Partial<Filters>) => ({
    ...state,
    ...patch,
  }));

  const navigate = (params: URLSearchParams, key: FilterKey | 'reset', patch: Partial<Filters>) => {
    const query = params.toString();
    setPendingKey(key);
    startTransition(() => {
      setOptimisticFilters(patch);
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  };

  const updateFilters = (key: FilterKey, value: string) => {
    haptic('selection');
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    navigate(params, key, { [key]: value || DEFAULTS[key] });
  };

  const resetFilters = () => {
    haptic('light');
    const params = new URLSearchParams(searchParams.toString());
    FILTER_KEYS.forEach((key) => params.delete(key));
    navigate(params, 'reset', DEFAULTS);
  };

  const years = Array.from({ length: 30 }, (_, i) => (new Date().getFullYear() - i).toString());

  const searching = Boolean(searchParams.get('q'));

  const fields: ChipField[] = [
    {
      key: 'genre',
      name: 'Filter by genre',
      value: filters.genre,
      fallback: genres.find((genre) => genre.id.toString() === filters.genre)?.name ?? 'Genre',
      options: [
        { value: '', label: 'All Genres' },
        ...genres
          .filter((genre) => !blocked.includes(genre.id))
          .map((genre) => ({ value: genre.id.toString(), label: genre.name })),
      ],
    },
    {
      key: 'year',
      name: 'Filter by year',
      value: filters.year,
      options: [{ value: '', label: 'All Years' }, ...years.map((year) => ({ value: year, label: year }))],
    },
    // TMDB's title search doesn't say where a movie is from, so country sits out while searching.
    ...(searching
      ? []
      : [
          {
            key: 'country',
            name: 'Filter by country',
            value: filters.country,
            options: [
              { value: '', label: 'All Countries' },
              ...COUNTRIES.map((country) => ({ value: country.code, label: country.name })),
            ],
          },
        ]),
    {
      key: 'sortBy',
      name: 'Sort by',
      sort: true,
      value: filters.sortBy,
      // The default order while searching is TMDB's own relevance.
      options: SORT_OPTIONS.map((option) =>
        searching && option.value === DEFAULT_SORT ? { ...option, label: 'Best Match' } : option
      ),
    },
  ];

  return (
    <FilterChips
      fields={fields}
      onChange={(key, value) => updateFilters(key as FilterKey, value)}
      onReset={resetFilters}
      pending={isPending ? pendingKey : null}
    />
  );
};

export default FilterBar;
