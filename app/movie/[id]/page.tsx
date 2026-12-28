import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Home from '@/app/page';
import Opener from '@/components/movie-modal/opener';
import { load, meta, parse } from '@/lib/share';

/*
 * Shared link to a title. Renders Home with the detail modal open on it, so the
 * link lands on the same sheet the sender was looking at; closing it leaves you
 * on Home.
 */

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return meta('movie', (await params).id);
}

export default async function MoviePage({ params }: PageProps) {
  const id = parse((await params).id);
  if (!id || !(await load('movie', id))) notFound();

  return (
    <>
      <Home />
      <Opener id={id} type="movie" />
    </>
  );
}
