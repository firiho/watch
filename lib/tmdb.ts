import { parse, spread } from './genres';
import { order } from './narrow';

export interface ContentItem {
  id: number;
  title: string;
  year: string;
  releaseDate?: string;
  rating: string;
  image: string;
  backdrop?: string;
  description?: string;
  quality?: string;
  mediaType: 'movie' | 'tv';
  genres?: Genre[];
  /** TMDB genre ids, as list endpoints return them (details carry `genres` instead). */
  genreIds?: number[];
  runtime?: number;
  status?: string;
  tagline?: string;
  originalTitle?: string;
  originalLanguage?: string;
  spokenLanguages?: string[];
  productionCountries?: string[];
  homepage?: string;
  imdbId?: string;
  voteCount?: number;
  popularity?: number;
  budget?: number;
  revenue?: number;
  seasons?: Season[];
  providers?: WatchProvider[];
  providerLink?: string;
  cast?: CastMember[];
  directors?: PersonSummary[];
  productionStudios?: string[];
  creators?: string[];
  networks?: string[];
  isHD?: boolean;
  releaseHistory?: Array<{
    type: number;
    label: string;
    date: string; // calendar day, "YYYY-MM-DD"
  }>;
  lastEpisode?: {
    season: number;
    episode: number;
    name: string;
  };
  recommendations?: ContentItem[];
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface PersonSummary {
  id: number;
  name: string;
}

export interface Season {
  id: number;
  name: string;
  overview: string;
  poster_path: string;
  season_number: number;
  episode_count: number;
  air_date: string;
}

export interface Episode {
  id: number;
  name: string;
  overview: string;
  still_path: string;
  episode_number: number;
  air_date: string;
  runtime: number;
}

const TMDB_API_TOKEN = process.env.TMDB_API_TOKEN;
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';

// TMDB release type 4 = Digital (HD/streaming purchase). A movie counts as
// "out in HD" only once a type-4 release exists AND its release_date has passed.
function isHDReleased(releaseDates: any[] = [], now: Date = new Date()): boolean {
  return releaseDates.some((rd: any) => {
    if (rd?.type !== 4 || !rd?.release_date) return false;
    const releaseDate = new Date(rd.release_date);
    if (Number.isNaN(releaseDate.getTime())) return false;
    return releaseDate <= now;
  });
}

// Maps TMDB recommendation results into lightweight ContentItems for the
// "More Like This" row. Falls back to the parent's media type when TMDB omits it.
function mapRecommendations(results: any[] = [], fallbackType: 'movie' | 'tv'): ContentItem[] {
  return results
    .filter((item: any) => item.poster_path)
    .slice(0, 12)
    .map((item: any) => {
      const mediaType: 'movie' | 'tv' =
        item.media_type === 'tv' || item.media_type === 'movie' ? item.media_type : fallbackType;
      return {
        id: item.id,
        title: item.title || item.name,
        year: (item.release_date || item.first_air_date)?.split('-')[0] || 'N/A',
        releaseDate: item.release_date || item.first_air_date || undefined,
        rating: typeof item.vote_average === 'number' ? item.vote_average.toFixed(1) : '0.0',
        image: `${IMAGE_BASE_URL}${item.poster_path}`,
        description: item.overview,
        mediaType,
        genreIds: item.genre_ids,
      };
    });
}

// Maps a movie or TV entry from TMDB's discover and search lists.
function toItem(item: any, mediaType: 'movie' | 'tv'): ContentItem {
  return {
    id: item.id,
    title: item.title || item.name,
    year: (item.release_date || item.first_air_date)?.split('-')[0] || 'N/A',
    releaseDate: item.release_date || item.first_air_date || undefined,
    rating: typeof item.vote_average === 'number' ? item.vote_average.toFixed(1) : '0.0',
    image: `${IMAGE_BASE_URL}${item.poster_path}`,
    backdrop: `https://image.tmdb.org/t/p/w780${item.backdrop_path}`,
    description: item.overview,
    mediaType,
    genreIds: item.genre_ids,
    voteCount: item.vote_count,
  };
}

// TMDB stores release dates as calendar days but serializes them as midnight-UTC
// timestamps ("2026-11-20T00:00:00.000Z"). Keep just the day: read as an instant,
// it formats as the day before anywhere west of UTC.
function toCalendarDay(value: string): string {
  return /^\d{4}-\d{2}-\d{2}T/.test(value) ? value.slice(0, 10) : value;
}

function getReleaseHistoryFromUSReleaseDates(releaseDates: any[] = []) {
  const targetTypes = [3, 4];
  const history = targetTypes
    .map((type) => {
      const matches = releaseDates
        .filter((rd: any) => rd.type === type && rd.release_date)
        .sort((a: any, b: any) => new Date(a.release_date).getTime() - new Date(b.release_date).getTime());

      if (!matches.length) return null;

      return {
        type,
        label: type === 4 ? 'HD' : 'Theaters',
        date: toCalendarDay(matches[0].release_date),
      };
    })
    .filter(Boolean) as Array<{ type: number; label: string; date: string }>;

  return history;
}

async function tmdbFetch(endpoint: string, options: RequestInit = {}) {
  const url = `${TMDB_BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      accept: 'application/json',
      Authorization: `Bearer ${TMDB_API_TOKEN}`,
    },
    next: { revalidate: 3600 }, // Cache for 1 hour
  });

  if (!response.ok) {
    throw new Error(`TMDB API error: ${response.statusText}`);
  }

  return response.json();
}

export async function getPersonDetails(id: string | number) {
  try {
    const data = await tmdbFetch(`/person/${id}?language=en-US`);
    return data;
  } catch (error) {
    console.error(`Error fetching details for person ${id}:`, error);
    return null;
  }
}

export async function getPersonCombinedCredits(id: string | number) {
  try {
    const data = await tmdbFetch(`/person/${id}/combined_credits?language=en-US`);
    return data;
  } catch (error) {
    console.error(`Error fetching credits for person ${id}:`, error);
    return null;
  }
}

function isReleased(dateStr?: string): boolean {
  if (!dateStr) return false;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return parsed <= today;
}

/** Three pages, so a top-10 rail still fills up after hidden genres are taken out. */
async function trending(path: string): Promise<any[]> {
  const pages = await Promise.all([1, 2, 3].map((page) => tmdbFetch(`/trending/${path}?language=en-US&page=${page}`)));
  const byId = new Map(pages.flatMap((page) => page.results).map((item: any) => [item.id, item]));
  return [...byId.values()];
}

export async function getTrendingMovies(): Promise<ContentItem[]> {
  try {
    const results = await trending('movie/week');
    return results
      .filter((movie: any) => isReleased(movie.release_date))
      .map((movie: any) => ({
        id: movie.id,
        title: movie.title,
        year: movie.release_date ? movie.release_date.split('-')[0] : 'N/A',
        releaseDate: movie.release_date || undefined,
        rating: movie.vote_average.toFixed(1),
        image: `${IMAGE_BASE_URL}${movie.poster_path}`,
        backdrop: `https://image.tmdb.org/t/p/w780${movie.backdrop_path}`,
        description: movie.overview,
        mediaType: 'movie',
        genreIds: movie.genre_ids,
      }));
  } catch (error) {
    console.error('Error fetching trending movies:', error);
    return [];
  }
}

export async function getTrendingTVShows(): Promise<ContentItem[]> {
  try {
    const results = await trending('tv/day');
    return results
      .filter((tv: any) => isReleased(tv.first_air_date))
      .map((tv: any) => ({
        id: tv.id,
        title: tv.name,
        year: tv.first_air_date ? tv.first_air_date.split('-')[0] : 'N/A',
        releaseDate: tv.first_air_date || undefined,
        rating: tv.vote_average.toFixed(1),
        image: `${IMAGE_BASE_URL}${tv.poster_path}`,
        backdrop: `https://image.tmdb.org/t/p/w780${tv.backdrop_path}`,
        description: tv.overview,
        mediaType: 'tv',
        genreIds: tv.genre_ids,
      }));
  } catch (error) {
    console.error('Error fetching popular TV shows:', error);
    return [];
  }
}

export async function getFeaturedContent(blocked: number[] = []): Promise<ContentItem[]> {
  try {
    const data = await tmdbFetch('/trending/all/day?language=en-US');
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    return data.results
      .filter((item: any) => {
        if (item.media_type !== 'movie' && item.media_type !== 'tv') return false;
        if (!item.backdrop_path) return false;
        if (item.genre_ids?.some((id: number) => blocked.includes(id))) return false;

        const releaseDate = item.release_date || item.first_air_date;
        if (!releaseDate) return false;

        const parsedDate = new Date(releaseDate);
        if (Number.isNaN(parsedDate.getTime())) return false;

        return parsedDate <= today;
      })
      .slice(0, 5)
      .map((item: any) => ({
        id: item.id,
        title: item.title || item.name,
        year: (item.release_date || item.first_air_date)?.split('-')[0] || 'N/A',
        releaseDate: item.release_date || item.first_air_date || undefined,
        rating: item.vote_average.toFixed(1),
        image: `https://image.tmdb.org/t/p/original${item.backdrop_path}`,
        description: item.overview,
        mediaType: item.media_type as 'movie' | 'tv',
        genreIds: item.genre_ids,
      }));
  } catch (error) {
    console.error('Error fetching featured content:', error);
    return [];
  }
}

// Personalized hero content: popular, already-released movies and shows matching ANY of
// the favorite genres and none of the blocked ones, with a usable landscape backdrop.
// Returns [] when no genres are given so callers can fall back to the default content.
export async function getFeaturedByGenres(genreIds: number[], blocked: number[] = []): Promise<ContentItem[]> {
  const ids = genreIds.filter((id) => Number.isInteger(id));
  if (ids.length === 0) return [];

  const today = new Date().toISOString().split('T')[0];

  const popular = async (type: 'movie' | 'tv'): Promise<ContentItem[]> => {
    try {
      const params = new URLSearchParams({
        include_adult: 'false',
        language: 'en-US',
        page: '1',
        sort_by: 'popularity.desc',
        with_genres: spread(ids).join('|'), // '|' = match ANY of these genres
        [type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte']: today,
        'vote_count.gte': '50',
      });
      if (blocked.length > 0) params.set('without_genres', blocked.join(','));

      const data = await tmdbFetch(`/discover/${type}?${params.toString()}`);
      return (data.results || [])
        .filter((item: any) => item.backdrop_path)
        .slice(0, 5)
        .map((item: any) => ({
          ...toItem(item, type),
          image: `https://image.tmdb.org/t/p/original${item.backdrop_path}`,
        }));
    } catch (error) {
      console.error(`Error fetching featured ${type} by genres:`, error);
      return [];
    }
  };

  // Alternate movies and shows. Genres only one of them has (Horror, Reality) fill up from that side.
  const [movies, shows] = await Promise.all([popular('movie'), popular('tv')]);
  return Array.from({ length: 5 }, (_, i) => [movies[i], shows[i]])
    .flat()
    .filter(Boolean)
    .slice(0, 5);
}

export interface WatchProvider {
  id: number;
  name: string;
  logo: string;
}

export async function getWatchProviders(id: number, type: 'movie' | 'tv'): Promise<{ providers: WatchProvider[], isHD?: boolean, lastEpisode?: { season: number, episode: number, name: string } }> {
  try {
    const endpoint = type === 'movie' 
      ? `/movie/${id}?append_to_response=watch/providers,release_dates`
      : `/tv/${id}?append_to_response=watch/providers`;
    
    const data = await tmdbFetch(endpoint);
    
    // Handle different response structures
    const providersData = type === 'movie' ? data['watch/providers']?.results?.US : data['watch/providers']?.results?.US;
    const flatrate = providersData?.flatrate || [];
    
    const providers = flatrate.slice(0, 3).map((provider: any) => ({
      id: provider.provider_id,
      name: provider.provider_name,
      logo: `https://image.tmdb.org/t/p/original${provider.logo_path}`,
    }));

    let isHD;
    if (type === 'movie' && data.release_dates) {
      const releaseDates = data.release_dates.results?.find((r: any) => r.iso_3166_1 === 'US')?.release_dates || [];
      isHD = isHDReleased(releaseDates);
    }

    let lastEpisode;
    if (type === 'tv' && data.last_episode_to_air) {
      lastEpisode = {
        season: data.last_episode_to_air.season_number,
        episode: data.last_episode_to_air.episode_number,
        name: data.last_episode_to_air.name,
      };
    }

    return { providers, isHD, lastEpisode };
  } catch (error) {
    console.error(`Error fetching watch providers for ${type} ${id}:`, error);
    return { providers: [], isHD: false };
  }
}

export interface Genre {
  id: number;
  name: string;
}

export async function getGenres(type: 'movie' | 'tv'): Promise<Genre[]> {
  try {
    const data = await tmdbFetch(`/genre/${type}/list?language=en-US`);
    return data.genres;
  } catch (error) {
    console.error(`Error fetching genres for ${type}:`, error);
    return [];
  }
}

export interface DiscoverFilters {
  genre?: string;
  year?: string;
  country?: string;
  // Canonical sort key: 'popular' | 'top_rated' | 'newest' | 'most_reviewed'
  sortBy?: string;
  /** Comma-separated genre ids to leave out. */
  hide?: string;
}

export interface DiscoverResult {
  results: ContentItem[];
  page: number;
  totalPages: number;
}

// Minimum vote counts so "Top Rated" surfaces well-known titles rather than
// obscure ones with a perfect score from a handful of votes.
const TOP_RATED_MIN_VOTES = { movie: 300, tv: 100 } as const;

export async function discoverContent(
  type: 'movie' | 'tv',
  filters: DiscoverFilters,
  page = 1
): Promise<DiscoverResult> {
  try {
    const today = new Date().toISOString().split('T')[0];
    const dateField = type === 'movie' ? 'primary_release_date' : 'first_air_date';

    const params = new URLSearchParams({
      include_adult: 'false',
      language: 'en-US',
      page: String(page),
    });

    switch (filters.sortBy) {
      case 'top_rated':
        params.set('sort_by', 'vote_average.desc');
        params.set('vote_count.gte', String(TOP_RATED_MIN_VOTES[type]));
        break;
      case 'newest':
        // Only already-released titles, newest first; a small vote floor drops empty placeholders.
        params.set('sort_by', `${dateField}.desc`);
        params.set(`${dateField}.lte`, today);
        params.set('vote_count.gte', '10');
        break;
      case 'most_reviewed':
        params.set('sort_by', 'vote_count.desc');
        break;
      case 'popular':
      default:
        params.set('sort_by', 'popularity.desc');
        break;
    }

    if (filters.genre) {
      params.append('with_genres', filters.genre);
    }

    // A genre picked in the filter wins over one hidden in settings.
    const hide = parse(filters.hide ?? null).filter((id) => String(id) !== filters.genre);
    if (hide.length > 0) {
      params.append('without_genres', hide.join(','));
    }

    if (filters.country) {
      params.append('with_origin_country', filters.country.toUpperCase());
    }

    if (filters.year) {
      if (type === 'movie') {
        params.append('primary_release_year', filters.year);
      } else {
        params.append('first_air_date_year', filters.year);
      }
    }

    if (type === 'movie') {
      params.append('include_video', 'false');
    } else {
      params.append('include_null_first_air_dates', 'false');
    }

    const data = await tmdbFetch(`/discover/${type}?${params.toString()}`);
    const results: ContentItem[] = (data.results || []).map((item: any) => toItem(item, type));

    return {
      results,
      page: data.page || page,
      totalPages: Math.min(data.total_pages || 1, 500), // TMDB caps discover at 500 pages
    };
  } catch (error) {
    console.error(`Error discovering ${type}:`, error);
    return { results: [], page, totalPages: 0 };
  }
}

export async function getMovieDetails(id: number): Promise<ContentItem | null> {
  try {
    const data = await tmdbFetch(`/movie/${id}?language=en-US&append_to_response=watch/providers,credits,release_dates,recommendations`);
    const providersData = data['watch/providers']?.results?.US;
    const credits = data.credits;
    const recommendations = mapRecommendations(data.recommendations?.results, 'movie');
    const releaseDates = data.release_dates?.results?.find((r: any) => r.iso_3166_1 === 'US')?.release_dates || [];
    const isHD = isHDReleased(releaseDates);
    const releaseHistory = getReleaseHistoryFromUSReleaseDates(releaseDates);
    const directorMap = new Map<number, string>();
    for (const member of credits?.crew || []) {
      if (member?.job === 'Director' && typeof member?.name === 'string' && typeof member?.id === 'number') {
        directorMap.set(member.id, member.name);
      }
    }
    const directors = Array.from(directorMap.entries()).map(([directorId, directorName]) => ({
      id: directorId,
      name: directorName,
    }));
    
    return {
      id: data.id,
      title: data.title,
      year: data.release_date ? data.release_date.split('-')[0] : 'N/A',
      releaseDate: data.release_date || undefined,
      rating: data.vote_average.toFixed(1),
      image: `${IMAGE_BASE_URL}${data.poster_path}`,
      backdrop: `https://image.tmdb.org/t/p/original${data.backdrop_path}`,
      description: data.overview,
      mediaType: 'movie',
      genres: data.genres,
      runtime: data.runtime,
      status: data.status,
      tagline: data.tagline,
      originalTitle: data.original_title,
      originalLanguage: data.original_language,
      spokenLanguages: (data.spoken_languages || [])
        .map((language: any) => language.english_name || language.name)
        .filter(Boolean),
      productionCountries: (data.production_countries || [])
        .map((country: any) => country.name)
        .filter(Boolean),
      homepage: data.homepage || undefined,
      imdbId: data.imdb_id || undefined,
      voteCount: typeof data.vote_count === 'number' ? data.vote_count : undefined,
      popularity: typeof data.popularity === 'number' ? data.popularity : undefined,
      budget: data.budget,
      revenue: data.revenue,
      providerLink: providersData?.link,
      providers: providersData?.flatrate?.map((p: any) => ({
        id: p.provider_id,
        name: p.provider_name,
        logo: `https://image.tmdb.org/t/p/original${p.logo_path}`,
      })),
      cast: credits?.cast?.slice(0, 10).map((c: any) => ({
        id: c.id,
        name: c.name,
        character: c.character,
        profile_path: c.profile_path ? `https://image.tmdb.org/t/p/w200${c.profile_path}` : null,
      })),
      directors,
      productionStudios: (data.production_companies || [])
        .map((studio: any) => studio.name)
        .filter(Boolean)
        .slice(0, 5),
      isHD,
      releaseHistory,
      recommendations,
    };
  } catch (error) {
    console.error(`Error fetching movie details for ${id}:`, error);
    return null;
  }
}

export async function getTVDetails(id: number): Promise<ContentItem | null> {
  try {
    const data = await tmdbFetch(`/tv/${id}?language=en-US&append_to_response=watch/providers,credits,recommendations`);
    const providersData = data['watch/providers']?.results?.US;
    const credits = data.credits;
    const recommendations = mapRecommendations(data.recommendations?.results, 'tv');

    return {
      id: data.id,
      title: data.name,
      year: data.first_air_date ? data.first_air_date.split('-')[0] : 'N/A',
      releaseDate: data.first_air_date || undefined,
      rating: data.vote_average.toFixed(1),
      image: `${IMAGE_BASE_URL}${data.poster_path}`,
      backdrop: `https://image.tmdb.org/t/p/original${data.backdrop_path}`,
      description: data.overview,
      mediaType: 'tv',
      genres: data.genres,
      status: data.status,
      tagline: data.tagline,
      originalTitle: data.original_name,
      originalLanguage: data.original_language,
      spokenLanguages: (data.spoken_languages || [])
        .map((language: any) => language.english_name || language.name)
        .filter(Boolean),
      productionCountries: (data.production_countries || [])
        .map((country: any) => country.name)
        .filter(Boolean),
      homepage: data.homepage || undefined,
      voteCount: typeof data.vote_count === 'number' ? data.vote_count : undefined,
      popularity: typeof data.popularity === 'number' ? data.popularity : undefined,
      seasons: data.seasons.map((s: any) => ({
        id: s.id,
        name: s.name,
        overview: s.overview,
        poster_path: s.poster_path ? `${IMAGE_BASE_URL}${s.poster_path}` : '',
        season_number: s.season_number,
        episode_count: s.episode_count,
        air_date: s.air_date,
      })),
      providerLink: providersData?.link,
      providers: providersData?.flatrate?.map((p: any) => ({
        id: p.provider_id,
        name: p.provider_name,
        logo: `https://image.tmdb.org/t/p/original${p.logo_path}`,
      })),
      cast: credits?.cast?.slice(0, 10).map((c: any) => ({
        id: c.id,
        name: c.name,
        character: c.character,
        profile_path: c.profile_path ? `https://image.tmdb.org/t/p/w200${c.profile_path}` : null,
      })),
      creators: (data.created_by || [])
        .map((creator: any) => creator.name)
        .filter(Boolean)
        .slice(0, 5),
      productionStudios: (data.production_companies || [])
        .map((studio: any) => studio.name)
        .filter(Boolean)
        .slice(0, 5),
      networks: (data.networks || [])
        .map((network: any) => network.name)
        .filter(Boolean)
        .slice(0, 5),
      lastEpisode: data.last_episode_to_air ? {
        season: data.last_episode_to_air.season_number,
        episode: data.last_episode_to_air.episode_number,
        name: data.last_episode_to_air.name,
      } : undefined,
      recommendations,
    };
  } catch (error) {
    console.error(`Error fetching TV details for ${id}:`, error);
    return null;
  }
}

export async function getTVSeasonDetails(id: number, seasonNumber: number): Promise<Episode[]> {
  try {
    const data = await tmdbFetch(`/tv/${id}/season/${seasonNumber}?language=en-US`);
    return data.episodes.map((e: any) => ({
      id: e.id,
      name: e.name,
      overview: e.overview,
      still_path: e.still_path ? `https://image.tmdb.org/t/p/w300${e.still_path}` : '',
      episode_number: e.episode_number,
      air_date: e.air_date,
      runtime: e.runtime,
    }));
  } catch (error) {
    console.error(`Error fetching TV season ${seasonNumber} for ${id}:`, error);
    return [];
  }
}

/** TMDB returns 20 results a page; filters need more than the first page to work with. */
const SEARCH_MAX_PAGES = 8;

async function searchPages(endpoint: string): Promise<{ results: any[]; more: boolean }> {
  const first = await tmdbFetch(`${endpoint}&page=1`);
  const total = first.total_pages || 1;
  const rest = await Promise.allSettled(
    Array.from({ length: Math.min(total, SEARCH_MAX_PAGES) - 1 }, (_, i) => tmdbFetch(`${endpoint}&page=${i + 2}`))
  );
  const pages = [first, ...rest.flatMap((page) => (page.status === 'fulfilled' ? [page.value] : []))];

  // Titles can shift between pages as TMDB re-ranks them.
  const seen = new Set<string>();
  const results = pages
    .flatMap((page) => page.results || [])
    .filter((item: any) => {
      const key = `${item.media_type}-${item.id}`;
      return !seen.has(key) && seen.add(key);
    });

  return { results, more: total > SEARCH_MAX_PAGES };
}

const SEARCH_PAGE_SIZE = 20;

// Search within movies or within TV, narrowed by the same filters as discover. TMDB's search
// only takes a year, so genre and sort are applied here; it has no usable country.
export async function searchTitles(
  type: 'movie' | 'tv',
  query: string,
  filters: DiscoverFilters,
  page = 1
): Promise<DiscoverResult> {
  const params = new URLSearchParams({ query, include_adult: 'false', language: 'en-US' });
  if (filters.year) params.set(type === 'movie' ? 'primary_release_year' : 'first_air_date_year', filters.year);

  const { results } = await searchPages(`/search/${type}?${params.toString()}`);
  const items = order(
    results
      .filter((item) => !filters.genre || item.genre_ids?.includes(Number(filters.genre)))
      .map((item) => toItem(item, type)),
    filters.sortBy
  );

  return {
    results: items.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE),
    page,
    totalPages: Math.ceil(items.length / SEARCH_PAGE_SIZE),
  };
}

/** `more`: TMDB has further matches beyond the ones returned. */
export async function searchMulti(query: string): Promise<{ items: ContentItem[]; more: boolean }> {
  try {
    const { results, more } = await searchPages(
      `/search/multi?query=${encodeURIComponent(query)}&language=en-US&include_adult=false`
    );
    const items = results
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .map((item) => toItem(item, item.media_type));
    return { items, more };
  } catch (error) {
    console.error(`Error searching multi for ${query}:`, error);
    return { items: [], more: false };
  }
}
