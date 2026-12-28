'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import { useReminders } from '@/context/reminder-context';
import { ContentItem } from '@/lib/tmdb';

interface ToggleReminderArgs {
  id: number;
  title: string;
  mediaType: 'movie' | 'tv';
  preloaded?: ContentItem | null;
}

/**
 * Shared reminder button used by movie cards and the detail modal. A title with a
 * reminder opens the reminder sheet (what it's set for, change, remove); a show
 * without one opens the same sheet to choose; a movie without one is set directly.
 * Exposes a `pending` flag for the UI.
 */
export function useToggleReminder() {
  const { user } = useAuth();
  const { hasReminder, addReminder, openReminder } = useReminders();
  const [pending, setPending] = useState(false);

  const toggleReminder = useCallback(
    async ({ id, title, mediaType, preloaded }: ToggleReminderArgs) => {
      if (!user || pending) return;
      setPending(true);
      try {
        if (hasReminder(id) || mediaType === 'tv') {
          await openReminder({ id, title, mediaType, preloaded });
          return;
        }

        await addReminder({ id, name: title, type: 'movie' });
      } catch (error) {
        console.error('Error toggling reminder:', error);
      } finally {
        setPending(false);
      }
    },
    [user, pending, hasReminder, addReminder, openReminder]
  );

  return { toggleReminder, pending };
}
