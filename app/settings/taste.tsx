'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useProfile } from '@/context/profile-context';
import { GENRES } from '@/lib/genres';
import { haptic } from '@/lib/haptics';
import styles from './taste.module.css';

type Mode = 'favorite' | 'hidden';

const HeartIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 20.7 4.3 13a5 5 0 0 1 7.1-7.1l.6.6.6-.6a5 5 0 0 1 7.1 7.1z" />
  </svg>
);

const HiddenIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-2.4 3.2M6.6 6.6A15.7 15.7 0 0 0 2.5 12S6 19 12 19a9.3 9.3 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="m3.5 3.5 17 17" />
  </svg>
);

const MODES: { value: Mode; label: string; icon: () => React.ReactNode }[] = [
  { value: 'favorite', label: 'Favorites', icon: HeartIcon },
  { value: 'hidden', label: 'Hidden', icon: HiddenIcon },
];

/**
 * Favorite and hidden genres in one grid. The switch decides what a tap does; a genre is
 * only ever one or the other, so tapping one from the other group moves it. Saves on tap:
 * Firestore applies the write locally first, so the profile is always the current state.
 */
export default function Taste() {
  const { profile, loading, updateProfile } = useProfile();
  const [mode, setMode] = useState<Mode>('favorite');

  const picked: Record<Mode, number[]> = {
    favorite: profile?.favoriteGenres ?? [],
    hidden: profile?.hiddenGenres ?? [],
  };

  const save = (next: Record<Mode, number[]>) => {
    haptic('selection');
    updateProfile({ favoriteGenres: next.favorite, hiddenGenres: next.hidden }).catch(() => {
      toast.error('Could not save your genres. Please try again.');
    });
  };

  const toggle = (id: number) => {
    const other: Mode = mode === 'favorite' ? 'hidden' : 'favorite';
    const on = picked[mode].includes(id);
    save({
      [mode]: on ? picked[mode].filter((genre) => genre !== id) : [...picked[mode], id],
      [other]: picked[other].filter((genre) => genre !== id),
    } as Record<Mode, number[]>);
  };

  return (
    <div className={styles.taste} data-mode={mode}>
      <div className={styles.bar}>
        <div className={styles.modes} role="group" aria-label="What tapping a genre does">
          {MODES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              className={styles.mode}
              data-mode={value}
              aria-pressed={mode === value}
              onClick={() => {
                if (mode === value) return;
                haptic('selection');
                setMode(value);
              }}
            >
              <Icon />
              {label}
              {picked[value].length > 0 && <span className={styles.count}>{picked[value].length}</span>}
            </button>
          ))}
        </div>

        {picked[mode].length > 0 && (
          <button type="button" className={styles.clear} onClick={() => save({ ...picked, [mode]: [] })}>
            Clear
          </button>
        )}
      </div>

      <div className={styles.grid}>
        {GENRES.map(({ id, name }) => {
          const state: Mode | undefined = picked.hidden.includes(id)
            ? 'hidden'
            : picked.favorite.includes(id)
              ? 'favorite'
              : undefined;
          return (
            <button
              key={id}
              type="button"
              className={styles.tile}
              data-state={state}
              aria-pressed={state === mode}
              disabled={loading}
              onClick={() => toggle(id)}
            >
              <span className={styles.name}>{name}</span>
              {state && (
                <span className={styles.badge}>
                  {state === 'favorite' ? <HeartIcon /> : <HiddenIcon />}
                  <span className="sr-only">{state === 'favorite' ? 'Favorite' : 'Hidden'}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className={styles.note}>
        {mode === 'favorite'
          ? 'Favorites pick what the spotlight on Home shows you.'
          : 'Hidden genres stay out of Home, Movies, TV Shows and More Like This. Search, Recs and My List still show everything. TV lumps Sci-Fi with Fantasy and Action with Adventure, so hiding one hides both there unless the other is a favorite.'}
      </p>
    </div>
  );
}
