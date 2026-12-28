'use client';

import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';

export interface ActiveItem {
  id: number;
  type: 'movie' | 'tv';
}

export interface ModalActions {
  openModal: (id: number, type: 'movie' | 'tv') => void;
  closeModal: () => void;
  /**
   * Calls `listener` every time a title opens (switching titles included) and returns the
   * unsubscribe function. Lets a component react to an open without re-rendering on every
   * open and close, which reading `activeItem` would cause.
   */
  onModalOpen: (listener: () => void) => () => void;
  /** Whether a title is open right now, read without subscribing to changes. */
  isModalOpen: () => boolean;
}

// Two contexts on purpose: every card and filmography row needs the actions, but only the few
// components that react to the open title should re-render when it changes.
const ModalActionsContext = createContext<ModalActions | null>(null);
const ModalStateContext = createContext<ActiveItem | null>(null);

/*
 * Shareable address: while a title is open the address bar shows /movie/[id] or
 * /tv/[id] (the routes in app/), so copying it gives a link that opens the same
 * sheet. Closing puts the page's own address back.
 *
 * The swap goes through History.prototype on purpose. Next wraps
 * window.history.replaceState to feed its router, and the router must not hear
 * about this: nothing navigated, and usePathname / useSearchParams changing
 * under the page would reset its filters and nav state. The entry's state is
 * passed back as it was (Next keeps its route tree there), plus the page's own
 * address under BASE_KEY, so an entry left behind with a title address can be
 * put right when the browser returns to it (see the popstate listener below).
 */
const TITLE_PATH = /^\/(movie|tv)\/\d+\/?$/;
const BASE_KEY = '__watchBase';

const here = () => window.location.pathname + window.location.search + window.location.hash;

function swap(url: string, base: string | null): void {
  try {
    const state: Record<string, unknown> = { ...(window.history.state ?? {}) };
    if (base === null) delete state[BASE_KEY];
    else state[BASE_KEY] = base;
    History.prototype.replaceState.call(window.history, state, '', url);
  } catch {
    // The address is a nicety: never let it break opening or closing a title.
  }
}

function createActions(setActiveItem: (item: ActiveItem | null) => void): ModalActions & { reset: () => void } {
  const openListeners = new Set<() => void>();
  let open = false;
  // The address to put back on close; null while nothing is open.
  let base: string | null = null;
  // True when the page itself is a title route (a shared link was loaded).
  let routed = false;
  return {
    openModal: (id, type) => {
      if (base === null) {
        routed = TITLE_PATH.test(window.location.pathname);
        base = routed ? '/' : here();
      }
      const url = `/${type}/${id}`;
      if (window.location.pathname !== url) swap(url, routed ? null : base);
      open = true;
      setActiveItem({ id, type });
      // Listeners usually set state of their own; React batches it into the commit that opens the modal.
      // Iterate a copy, since a listener may unsubscribe while it runs.
      for (const listener of [...openListeners]) listener();
    },
    closeModal: () => {
      const back = base;
      base = null;
      // Only when the address is still ours: a navigation while the title was open already moved it.
      if (back !== null && TITLE_PATH.test(window.location.pathname)) {
        // On a title route the router believes it is on /movie/[id]: tell it, so the nav shows Home.
        if (routed) window.history.replaceState(null, '', back);
        else swap(back, null);
      }
      routed = false;
      open = false;
      setActiveItem(null);
    },
    // Back / forward left the page the title was opened on: drop it without touching the address.
    reset: () => {
      base = null;
      routed = false;
      if (!open) return;
      open = false;
      setActiveItem(null);
    },
    onModalOpen: (listener) => {
      openListeners.add(listener);
      return () => {
        openListeners.delete(listener);
      };
    },
    isModalOpen: () => open,
  };
}

/**
 * Which title the detail modal shows. The modal itself owns presentation —
 * enter/exit animations and the body scroll lock (via useBodyScrollLock) — so
 * closing here simply clears the item and the sheet animates out on its own.
 */
export const ModalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeItem, setActiveItem] = useState<ActiveItem | null>(null);
  // Created once, so the actions context never changes and its consumers never re-render through it.
  const [actions] = useState(() => createActions(setActiveItem));

  useEffect(() => {
    // Capture, and registered before the router's own listener (child effects run
    // first): by the time Next reads the address it is the entry's real one.
    const onPop = (event: PopStateEvent) => {
      actions.reset();
      const kept = (event.state as Record<string, unknown> | null)?.[BASE_KEY];
      if (typeof kept === 'string' && TITLE_PATH.test(window.location.pathname)) swap(kept, null);
    };
    window.addEventListener('popstate', onPop, true);
    return () => window.removeEventListener('popstate', onPop, true);
  }, [actions]);

  return (
    <ModalActionsContext.Provider value={actions}>
      <ModalStateContext.Provider value={activeItem}>{children}</ModalStateContext.Provider>
    </ModalActionsContext.Provider>
  );
};

const useActionsContext = (hookName: string): ModalActions => {
  const actions = useContext(ModalActionsContext);
  if (!actions) {
    throw new Error(`${hookName} must be used within a ModalProvider`);
  }
  return actions;
};

/** The modal's actions alone. Never re-renders the caller when a title opens or closes. */
export const useModalActions = () => useActionsContext('useModalActions');

/**
 * The open title plus the actions. Re-renders the caller on every open and close, so use
 * useModalActions when you only need to open or close the modal.
 */
export const useModal = () => {
  const { openModal, closeModal } = useActionsContext('useModal');
  const activeItem = useContext(ModalStateContext);
  return useMemo(() => ({ activeItem, openModal, closeModal }), [activeItem, openModal, closeModal]);
};
