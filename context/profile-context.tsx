'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { useAuth } from './auth-context';
import { UserProfile, getUserProfileRef, saveUserProfile } from '@/lib/profile';
import { block, parse } from '@/lib/genres';

interface ProfileContextType {
  profile: UserProfile | null;
  /** displayName if set, otherwise the phone number, otherwise a generic label. */
  label: string;
  loading: boolean;
  /** TMDB genre ids to leave out while browsing (from the hidden genres). */
  blocked: number[];
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
}

/** Last known blocked genres, so hidden titles don't flash up while the profile loads. */
const BLOCKED_KEY = 'watch:blocked-genres';

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export const ProfileProvider = ({ children }: { children: React.ReactNode }) => {
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [blockedKey, setBlockedKey] = useState('');

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onSnapshot(
      getUserProfileRef(user.uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as UserProfile) : {});
        setLoading(false);
      },
      (error) => {
        console.error('Error subscribing to profile:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    try {
      if (profile) {
        const key = block(profile.hiddenGenres, profile.favoriteGenres).join(',');
        setBlockedKey(key);
        localStorage.setItem(BLOCKED_KEY, key);
      } else if (authLoading || user) {
        setBlockedKey(localStorage.getItem(BLOCKED_KEY) ?? '');
      } else {
        setBlockedKey('');
        localStorage.removeItem(BLOCKED_KEY);
      }
    } catch {
      /* storage unavailable (private mode): only the head start is lost */
    }
  }, [profile, authLoading, user]);

  const blocked = useMemo(() => parse(blockedKey), [blockedKey]);

  const updateProfile = async (data: Partial<UserProfile>) => {
    await saveUserProfile(data);
  };

  const label = profile?.displayName?.trim() || user?.phoneNumber || 'Account';

  return (
    <ProfileContext.Provider value={{ profile, label, loading, blocked, updateProfile }}>
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = () => {
  const context = useContext(ProfileContext);
  if (context === undefined) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return context;
};
