'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './filter-bar.module.css';

export interface ChipOption {
  value: string;
  label: string;
}

export interface ChipField {
  key: string;
  /** Names the control for screen readers, e.g. "Filter by genre". */
  name: string;
  value: string;
  /** The first option is the default: picking anything else marks the chip active. */
  options: ChipOption[];
  /** Shown when the value isn't one of the options (hand-edited URLs). */
  fallback?: string;
  /** Sort chips show the sort icon instead of a number. */
  sort?: boolean;
  /** An on/off chip: value is '' or 'on', and the one option is its label. */
  toggle?: boolean;
}

interface FilterChipsProps {
  fields: ChipField[];
  onChange: (key: string, value: string) => void;
  onReset: () => void;
  /** Key of the field being applied, or 'reset'. */
  pending?: string | null;
}

const Chevron = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M3 4.75 6 7.75l3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const SortIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="4" y1="6" x2="15" y2="6" />
    <line x1="4" y1="12" x2="12" y2="12" />
    <line x1="4" y1="18" x2="9" y2="18" />
    <polyline points="17 8 20 5 23 8" />
    <line x1="20" y1="5" x2="20" y2="19" />
  </svg>
);

const BellIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 9a6 6 0 0 0-12 0c0 6.5-2.5 8.5-2.5 8.500h17S18 15.5 18 9z" />
    <path d="M13.7 20.500a2 2 0 0 1-3.4 0" />
  </svg>
);

const ResetIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M3 3l6 6M9 3 3 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

const isActive = (field: ChipField) => field.value !== field.options[0].value;

/**
 * A row of filter pills. Each shows the current value of a native <select>, which covers
 * the whole chip at opacity 0, so taps, clicks and the keyboard all reach the real control
 * (iOS opens its own picker) while the chip stays content-sized.
 */
const FilterChips = ({ fields, onChange, onReset, pending = null }: FilterChipsProps) => {
  const hasActive = fields.some(isActive);

  // ---- Edge fades for the mobile chip scroller ------------------------------
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ start: false, end: false });

  const updateFade = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const start = el.scrollLeft > 2;
    const end = max - el.scrollLeft > 2;
    setFade((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateFade();
    if (typeof ResizeObserver === 'undefined') return;
    // Chip widths change with their labels, and the Reset chip comes and goes.
    const observer = new ResizeObserver(updateFade);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [updateFade, hasActive]);

  return (
    <div className={styles.filterBar} role="group" aria-label="Filters" aria-busy={pending !== null || undefined}>
      <div
        ref={scrollerRef}
        className={styles.scroller}
        onScroll={updateFade}
        data-fade-start={fade.start || undefined}
        data-fade-end={fade.end || undefined}
      >
        {fields.map((field, index) => {
          if (field.toggle) {
            const on = isActive(field);
            return (
              <button
                key={field.key}
                type="button"
                className={`${styles.chip} ${styles.toggle} ${on ? styles.active : ''}`}
                aria-pressed={on}
                aria-label={field.name}
                onClick={() => onChange(field.key, on ? '' : 'on')}
              >
                <span className={styles.icon} aria-hidden="true">
                  <BellIcon />
                </span>
                <span className={styles.value}>{field.options[0].label}</span>
              </button>
            );
          }
          const label =
            field.options.find((option) => option.value === field.value)?.label ?? field.fallback ?? field.value;
          return (
            <div key={field.key} className={`${styles.chip} ${isActive(field) ? styles.active : ''}`}>
              {field.sort ? (
                <span className={styles.icon} aria-hidden="true">
                  <SortIcon />
                </span>
              ) : (
                // Desktop "01." numbering (hidden on mobile).
                <span className={styles.index} aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}.
                </span>
              )}
              <span className={styles.value} aria-hidden="true">
                {label}
              </span>
              <span className={styles.chevron} aria-hidden="true">
                {pending === field.key ? <span className={styles.spinner} /> : <Chevron />}
              </span>
              <select
                className={styles.select}
                value={field.value}
                onChange={(e) => onChange(field.key, e.target.value)}
                aria-label={field.name}
              >
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}

        {hasActive && (
          <button type="button" className={styles.reset} onClick={onReset} aria-label="Reset filters">
            <ResetIcon />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default FilterChips;
