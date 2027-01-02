import { NextRequest, NextResponse } from 'next/server';
import { discoverContent, searchTitles } from '@/lib/tmdb';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get('type') === 'tv' ? 'tv' : 'movie';
  const page = Math.max(1, Math.min(500, Number(sp.get('page')) || 1));
  const query = sp.get('q')?.trim();
  const filters = {
    genre: sp.get('genre') || undefined,
    year: sp.get('year') || undefined,
    country: sp.get('country') || undefined,
    sortBy: sp.get('sortBy') || undefined,
    hide: sp.get('hide') || undefined,
  };

  try {
    const result = query
      ? await searchTitles(type, query, filters, page)
      : await discoverContent(type, filters, page);
    return NextResponse.json(result);
  } catch (error) {
    console.error(`Error searching ${type}:`, error);
    return NextResponse.json({ error: 'Failed to search' }, { status: 500 });
  }
}
