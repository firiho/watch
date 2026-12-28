'use client';

import { useEffect } from 'react';
import { useModalActions } from '@/context/modal-context';

/** Opens the detail modal on a title when a shared link (/movie/[id], /tv/[id]) loads. */
export default function Opener({ id, type }: { id: number; type: 'movie' | 'tv' }) {
  const { openModal } = useModalActions();

  useEffect(() => {
    openModal(id, type);
  }, [id, type, openModal]);

  return null;
}
