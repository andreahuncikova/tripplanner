// The link preview for the chat and the Stays tab: download the page, read it, remember it for an hour.
import { checkLink, fetchPage, PreviewError } from './fetchPage';
import { detailsFromUrl, parsePreview, platformOf } from './parse';
import { findPlace, placePhotoPath } from './places';
import { cityAt } from './osm';
import type { LinkPreview } from '../types';

export { checkLink, PreviewError };

// Pages change rarely, and a group often pastes the same link twice, so answers are kept for an hour
const CACHE_MS = 60 * 60 * 1000;
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; preview: LinkPreview }>();

function remember(key: string, preview: LinkPreview) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);   // the oldest one
  cache.set(key, { at: Date.now(), preview });
}

// A page that cannot be read (bot check, timeout) gives only the platform, and the user fills in the rest.
// Throws only for a link that may not be opened.
export async function getPreview(link: URL): Promise<LinkPreview> {
  const key = link.href;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.preview;

  try {
    const page = await fetchPage(link);
    // A bot check or an error page has no stay data; parsing it would only give a title like "Just a moment…"
    const preview: LinkPreview = page.status >= 200 && page.status < 300 && page.status !== 202
      ? parsePreview(page.html, page.url)
      : { url: page.url, platform: platformOf(page.url), complete: false };
    const filled = await withPlacePhoto(withUrlDetails(preview));
    remember(key, filled);
    return filled;
  } catch (e) {
    if (e instanceof PreviewError && e.status === 400) throw e;
    if (!(e instanceof PreviewError)) console.error('[preview]', (e as Error).message);
    return withPlacePhoto(withUrlDetails({ url: link.href, platform: platformOf(link.href), complete: false }));
  }
}

// No photo on the page (Booking): the photo of the place on Google Maps, found by its name and location.
// Only when GOOGLE_PLACES_KEY is set; see places.ts for what may be kept.
async function withPlacePhoto(p: LinkPreview): Promise<LinkPreview> {
  if (p.image || !p.title || p.platform === 'other') return p;
  const place = await findPlace([p.title, p.location].filter(Boolean).join(', '));
  if (!place) return p;
  const images = place.credits.map((_, n) => placePhotoPath(place.placeId, n));
  const withPhotos: LinkPreview = { ...p, image: images[0], images, placeId: place.placeId, imageCredits: place.credits };
  return withCity(withPhotos, place.at);
}

// A Booking link only tells the country ("Vietnam"), so the city comes from OpenStreetMap ("Phu Quoc, Vietnam")
async function withCity(p: LinkPreview, at?: { lat: number; lng: number }): Promise<LinkPreview> {
  if (p.city || !at) return p;
  const found = await cityAt(at.lat, at.lng);
  if (!found) return p;
  const country = found.country ?? p.location;
  return { ...p, city: found.city, cityCredit: 'osm', location: [found.city, country].filter(Boolean).join(', ') };
}

// When the page gave no title or location, take what the address tells (only Booking addresses carry them)
function withUrlDetails(p: LinkPreview): LinkPreview {
  if (p.title && p.location) return p;
  const fromUrl = detailsFromUrl(p.url);
  return { ...fromUrl, ...p, title: p.title ?? fromUrl.title, location: p.location ?? fromUrl.location };
}

// At most 30 previews in 10 minutes per person, for stays and chat links together
const LIMIT_WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 30;
const recent = new Map<string, number[]>();

export function allowPreview(userId: string): boolean {
  const now = Date.now();
  const list = (recent.get(userId) ?? []).filter(t => now - t < LIMIT_WINDOW_MS);
  if (list.length >= LIMIT) { recent.set(userId, list); return false; }
  list.push(now);
  recent.set(userId, list);
  return true;
}

// The first web link in a chat message, without a full stop or bracket right after it
export function firstLink(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[.,;:!?)\]]+$/, '') : null;
}
