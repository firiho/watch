'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import { useModalActions } from '@/context/modal-context';
import type { InboxItem } from '@/lib/inbox';
import { haptic } from '@/lib/haptics';
import { prefersReducedMotion, useMobileLayout, useOverlay } from '@/components/navbar/use-overlay';
import { WIGGLE, announcementFor } from './copy';
import { confirmInboxItem, dismissInboxItem, retryInbox, useInbox } from './inbox-store';
import { NotificationsList } from './notifications-bell';
import styles from './inbox-popup.module.css';

/*
 * Reminder notifications on the desktop layout: a round button floating at the
 * bottom right that opens into a Notifications panel and folds back into the
 * button. It only shows while there is something unread (or the panel is open).
 * Phones (≤768px) get the top bar's bell and a sheet instead
 * (notifications-bell.tsx). Both read the same inbox store and render the same
 * list, so there is one Firestore listener and one set of rows.
 */

const BADGE_MAX = 9;

interface DockProps {
  items: readonly InboxItem[];
  loaded: boolean;
  failed: boolean;
  acting: ReadonlySet<string>;
  /** The panel is about to open. */
  onExpand?: () => void;
  onOpenItem: (item: InboxItem) => void;
  onConfirm: (item: InboxItem) => void;
  onDismiss: (item: InboxItem) => void;
}

/** The floating button and its panel. Knows nothing about where the items come from. */
export function Dock({ items, loaded, failed, acting, onExpand, onOpenItem, onConfirm, onDismiss }: DockProps) {
  const { state, isOpen, isMounted, open, close, finish } = useOverlay(320);
  const titleId = useId();
  const panelId = useId();
  const dockRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bellRef = useRef<SVGSVGElement>(null);
  const seenRef = useRef<{ loaded: boolean; ids: Set<string> } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  // Bumped whenever something lands: replays the rings around the button.
  const [pulse, setPulse] = useState(0);

  const count = items.length;
  const shown = count > 0 || isMounted;

  // Something new (or the first unread on load): announce it, ring the button, swing the bell.
  useEffect(() => {
    const before = seenRef.current;
    seenRef.current = { loaded, ids: new Set(items.map((item) => item.id)) };
    if (!loaded) return;
    const fresh = before?.loaded ? items.filter((item) => !before.ids.has(item.id)) : items;
    if (fresh.length === 0) return;
    if (before?.loaded) setAnnouncement(announcementFor(fresh));
    setPulse((n) => n + 1);
    if (!prefersReducedMotion()) bellRef.current?.animate(WIGGLE, { duration: 760, easing: 'ease-in-out' });
  }, [items, loaded]);

  // Open: focus moves to the panel's title; a click elsewhere or Escape folds it.
  useEffect(() => {
    if (!isOpen) return;
    dockRef.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !dockRef.current?.contains(event.target)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // A dialog on top (title sheet, reminder picker) owns Escape.
      if (document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      close();
      buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, close]);

  const toggle = () => {
    haptic('selection');
    if (isOpen) {
      close();
      return;
    }
    onExpand?.();
    open();
  };

  const fold = () => {
    close();
    buttonRef.current?.focus({ preventScroll: true });
  };

  const openItem = (item: InboxItem) => {
    close();
    onOpenItem(item);
  };

  return (
    <div ref={dockRef} className={styles.dock} data-shown={shown} data-open={isOpen}>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>

      {isMounted && (
        <section
          id={panelId}
          className={styles.panel}
          data-state={state}
          role="dialog"
          aria-labelledby={titleId}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) finish();
          }}
        >
          <NotificationsList
            skin={styles}
            titleId={titleId}
            items={items}
            loaded={loaded}
            failed={failed}
            acting={acting}
            onOpenItem={openItem}
            onConfirm={onConfirm}
            onDismiss={onDismiss}
            aside={
              <>
                {count > 0 && (
                  <span className={styles.count} aria-hidden="true">
                    {count}
                  </span>
                )}
                <button type="button" className={styles.fold} onClick={fold} aria-label="Collapse notifications" title="Collapse">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              </>
            }
          />
        </section>
      )}

      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        onClick={toggle}
        tabIndex={shown ? undefined : -1}
        aria-hidden={shown ? undefined : true}
        aria-label={count > 0 ? `Notifications, ${count} new` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isMounted ? panelId : undefined}
      >
        {pulse > 0 && <span key={`ring-${pulse}`} className={styles.ring} aria-hidden="true" />}
        <span className={`${styles.glyph} ${styles.glyphBell}`} aria-hidden="true">
          <svg ref={bellRef} className={styles.bell} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
            <path d="M18 16.25V10.5a6 6 0 0 0-12 0v5.75L4.5 18h15Z" />
            <path d="M10 21a2.2 2.2 0 0 0 4 0" />
          </svg>
        </span>
        <span className={`${styles.glyph} ${styles.glyphClose}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
        {count > 0 && (
          <span key={`badge-${count}`} className={styles.badge} aria-hidden="true">
            {count > BADGE_MAX ? `${BADGE_MAX}+` : count}
          </span>
        )}
      </button>
    </div>
  );
}

const InboxPopup = () => {
  const { user } = useAuth();
  const { openModal } = useModalActions();
  const mobile = useMobileLayout();
  const uid = user?.uid ?? null;
  const { items, loaded, failed, acting } = useInbox(uid);

  // Desktop layout only; leaving it (a window narrowed to the phone layout) folds the panel.
  if (!uid || mobile) return null;

  const confirm = (item: InboxItem) => {
    if (acting.has(item.id) || item.type !== 'tv') return;
    haptic('success');
    void confirmInboxItem(uid, item);
  };

  const dismiss = (item: InboxItem) => {
    if (acting.has(item.id)) return;
    haptic('light');
    void dismissInboxItem(uid, item);
  };

  return (
    <Dock
      items={items}
      loaded={loaded}
      failed={failed}
      acting={acting}
      onExpand={retryInbox} // reconnects only if the listener had failed
      onOpenItem={(item) => openModal(item.reminderId, item.type)}
      onConfirm={confirm}
      onDismiss={dismiss}
    />
  );
};

export default InboxPopup;
