import { db, auth } from './firebase';
import { collection, doc, setDoc, deleteDoc, getDoc, getDocs, query, where } from 'firebase/firestore';

export interface ReminderItem {
  id: number;
  name: string;
  type: 'movie' | 'tv';
  /** @deprecated legacy HD flag — kept in sync with notifiedHD for older docs */
  notified?: boolean;
  notifiedTheaters?: boolean; // notified that the movie hit theaters (TMDB type 3)
  notifiedHD?: boolean; // notified that the movie is out in HD/digital (TMDB type 4)
  /**
   * TV: the last episode the user has been told about. The scheduler pings on the
   * first episode after it, then moves it forward. Episode 9999 stands for "the
   * whole season", so the next ping is the following season's first episode.
   */
  season?: number;
  episode?: number;
  /** TV: the episode the user picked, when they asked for a specific one. */
  target?: Target;
  timestamp?: string;
}

export interface Target {
  season: number;
  episode: number;
  name?: string;
}

type Aired = { season: number; episode: number };

const WHOLE_SEASON = 9999;
const before = (a: Aired, b: Aired) => a.season < b.season || (a.season === b.season && a.episode < b.episode);

/**
 * The specific episode a TV reminder is still waiting for, or null when it
 * simply follows every new episode. Pass the show's latest aired episode when
 * it's known: reminders saved before `target` existed can only be told apart by
 * a baseline that sits ahead of what has aired.
 */
export function pending(reminder: ReminderItem, latest?: Aired | null): Target | null {
  if (reminder.type !== 'tv' || reminder.season == null || reminder.episode == null) return null;
  const at: Aired = { season: reminder.season, episode: reminder.episode };
  if (reminder.target) return before(at, reminder.target) ? reminder.target : null;
  if (at.episode >= WHOLE_SEASON) return { season: at.season + 1, episode: 1 };
  if (latest && before(latest, at)) return { season: at.season, episode: at.episode + 1 };
  return null;
}

/** What a reminder is set for, in a few words: "Every new episode", "S2·E5", "Theaters and HD release". */
export function label(reminder: ReminderItem, latest?: Aired | null): string {
  if (reminder.type === 'movie') {
    if (reminder.notifiedHD ?? reminder.notified ?? false) return 'Out in HD';
    return reminder.notifiedTheaters ? 'HD release' : 'Theaters and HD release';
  }
  const target = pending(reminder, latest);
  return target ? `S${target.season}·E${target.episode}` : 'Every new episode';
}

export const addReminder = async (item: ReminderItem) => {
  const user = auth.currentUser;
  if (!user) return;

  const reminderRef = doc(db, 'users', user.uid, 'reminders', item.id.toString());
  
  const data: any = {
    ...item,
    timestamp: new Date().toISOString(),
  };

  if (item.type === 'movie') {
    // Track theatrical (type 3) and HD (type 4) milestones independently. The
    // scheduler uses `timestamp` as a baseline so milestones already passed at
    // add-time are marked silently instead of firing a stale notification.
    data.notifiedTheaters = item.notifiedTheaters ?? false;
    data.notifiedHD = item.notifiedHD ?? item.notified ?? false;
  }

  // Remove undefined fields for Firestore compatibility
  Object.keys(data).forEach(key => data[key] === undefined && delete data[key]);

  await setDoc(reminderRef, data);
};

export const removeReminder = async (itemId: number) => {
  const user = auth.currentUser;
  if (!user) return;

  const reminderRef = doc(db, 'users', user.uid, 'reminders', itemId.toString());
  await deleteDoc(reminderRef);
};

export const hasReminder = async (itemId: number): Promise<boolean> => {
  const user = auth.currentUser;
  if (!user) return false;

  const reminderRef = doc(db, 'users', user.uid, 'reminders', itemId.toString());
  const docSnap = await getDoc(reminderRef);
  return docSnap.exists();
};

export const getReminders = async (): Promise<ReminderItem[]> => {
  const user = auth.currentUser;
  if (!user) return [];

  const remindersRef = collection(db, 'users', user.uid, 'reminders');
  const querySnap = await getDocs(remindersRef);
  
  return querySnap.docs.map(doc => doc.data() as ReminderItem);
};
