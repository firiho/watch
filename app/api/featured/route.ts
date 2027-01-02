import { NextRequest, NextResponse } from 'next/server';
import { getFeaturedByGenres, getFeaturedContent } from '@/lib/tmdb';
import { parse } from '@/lib/genres';

export async function GET(req: NextRequest) {
  const genres = parse(req.nextUrl.searchParams.get('genres'));
  const hide = parse(req.nextUrl.searchParams.get('hide'));

  const results = genres.length > 0 ? await getFeaturedByGenres(genres, hide) : await getFeaturedContent(hide);
  return NextResponse.json({ results });
}
