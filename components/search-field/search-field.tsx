'use client';

import { useId, useRef, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import styles from './search-field.module.css';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Called on Enter. Without it, Enter just puts the keyboard away. */
  onSubmit?: () => void;
  /** Where the plain GET form goes if it's submitted before hydration. */
  action?: string;
  /** Shows a spinner in place of the magnifier. */
  pending?: boolean;
  /** Shows the "press Enter" hint. */
  hint?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const ClearIcon = () => (
  <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
    <path d="M3 3l6 6M9 3 3 9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** The search field used at the top of Search, Movies, TV Shows, Recs and My List. */
export default function SearchField({
  value,
  onChange,
  placeholder,
  onSubmit,
  action,
  pending,
  hint,
  inputRef,
}: SearchFieldProps) {
  const inputId = useId();
  const ownRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? ownRef;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (onSubmit) onSubmit();
    else ref.current?.blur();
  };

  const handleClear = () => {
    onChange('');
    ref.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Escape on an empty field leaves it (the browser clears a non-empty one).
    if (e.key === 'Escape' && !value) ref.current?.blur();
  };

  return (
    <form
      role="search"
      action={action}
      method="get"
      className={styles.form}
      onSubmit={handleSubmit}
      data-pending={pending || undefined}
    >
      <label htmlFor={inputId} className="sr-only">
        {placeholder}
      </label>
      <span className={styles.leading} aria-hidden="true">
        {pending ? <span className={styles.spinner} /> : <SearchIcon />}
      </span>
      <input
        ref={ref}
        id={inputId}
        name="q"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        enterKeyHint="search"
        inputMode="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        className={styles.input}
      />
      {hint && (
        <kbd className={styles.hint} aria-hidden="true">
          ↵
        </kbd>
      )}
      {value && (
        <button type="button" className={styles.clear} onClick={handleClear} aria-label="Clear search">
          <span className={styles.clearDot}>
            <ClearIcon />
          </span>
        </button>
      )}
    </form>
  );
}
