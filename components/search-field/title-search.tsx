'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SEARCH_DEBOUNCE_MS } from '@/lib/constants';
import SearchField from './search-field';

/** Writes `?q=` without a server round trip; the grid below reads it from the URL. */
const write = (value: string) => {
  const params = new URLSearchParams(window.location.search);
  if (value) params.set('q', value);
  else params.delete('q');
  const query = params.toString();
  window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
};

/** Search-as-you-type for Movies and TV Shows. Works alongside the filters. */
export default function TitleSearch({ type }: { type: 'movie' | 'tv' }) {
  const query = useSearchParams().get('q') ?? '';
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  /** The last query this field put in the URL. */
  const sent = useRef(query);
  const [value, setValue] = useState(query);

  // The query can also change from elsewhere (back/forward, tapping the page's own nav
  // link). Our own writes are skipped: they can land after the next keystroke.
  useEffect(() => {
    if (query === sent.current) return;
    sent.current = query;
    setValue(query);
  }, [query]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const send = (next: string) => {
    sent.current = next;
    write(next);
  };

  const handleChange = (next: string) => {
    setValue(next);
    window.clearTimeout(timer.current);
    const trimmed = next.trim();
    // Clearing is instant; typing waits for a pause.
    if (!trimmed) send('');
    else timer.current = window.setTimeout(() => send(trimmed), SEARCH_DEBOUNCE_MS);
  };

  const handleSubmit = () => {
    window.clearTimeout(timer.current);
    send(value.trim());
    inputRef.current?.blur();
  };

  return (
    <SearchField
      value={value}
      onChange={handleChange}
      onSubmit={handleSubmit}
      inputRef={inputRef}
      placeholder={type === 'tv' ? 'Search TV shows' : 'Search movies'}
    />
  );
}
