'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import SearchField from '@/components/search-field/search-field';

interface SearchPageInputProps {
  /** The current `?q=` value; prefills the field and keeps it in sync. */
  initialQuery?: string;
}

/**
 * The search field at the top of /search. Submits to `/search?q=` (the same
 * URL the navbar search uses) with a client-side navigation, and degrades to a
 * plain GET form before hydration.
 */
export default function SearchPageInput({ initialQuery = '' }: SearchPageInputProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialQuery);
  const [syncedQuery, setSyncedQuery] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();

  // The query can change from elsewhere (navbar search, back/forward).
  if (initialQuery !== syncedQuery) {
    setSyncedQuery(initialQuery);
    setValue(initialQuery);
  }

  // Desktop only: an empty search page is waiting for typing. On touch screens
  // focusing would throw up the keyboard before the user asked for it.
  useEffect(() => {
    if (initialQuery) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    inputRef.current?.focus({ preventScroll: true });
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trimmed = value.trim();
  const isDirty = trimmed !== '' && trimmed !== initialQuery;

  const handleSubmit = () => {
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }
    // Drop the keyboard so the results are visible.
    inputRef.current?.blur();
    if (trimmed === initialQuery) return;
    startTransition(() => {
      // This field only lives on /search, so a new query replaces the entry: Back then
      // leaves search instead of stepping through every earlier result set.
      router.replace(`/search?q=${encodeURIComponent(trimmed)}`);
    });
  };

  return (
    <SearchField
      value={value}
      onChange={setValue}
      onSubmit={handleSubmit}
      action="/search"
      pending={isPending}
      hint={isDirty}
      inputRef={inputRef}
      placeholder="Search movies & TV shows"
    />
  );
}
