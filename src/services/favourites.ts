import type { SearchListing } from "@/services/api";

const STORAGE_KEY = "lotlens_favourites";

export interface FavouriteListing extends SearchListing {
  favouritedAt: string;
}

function readAll(): FavouriteListing[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as FavouriteListing[];
  } catch {
    return [];
  }
}

function writeAll(items: FavouriteListing[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function listingKey(listing: SearchListing): string {
  return (listing.address ?? "") + "|" + (listing.postcode ?? "") + "|" + (listing.url ?? "");
}

export function getFavourites(): FavouriteListing[] {
  return readAll().sort(
    (a, b) => new Date(b.favouritedAt).getTime() - new Date(a.favouritedAt).getTime()
  );
}

export function isFavourited(listing: SearchListing): boolean {
  const key = listingKey(listing);
  return readAll().some((f) => listingKey(f) === key);
}

export function addFavourite(listing: SearchListing): void {
  const all = readAll();
  const key = listingKey(listing);
  if (all.some((f) => listingKey(f) === key)) return;
  all.push({ ...listing, favouritedAt: new Date().toISOString() });
  writeAll(all);
}

export function removeFavourite(listing: SearchListing): void {
  const key = listingKey(listing);
  writeAll(readAll().filter((f) => listingKey(f) !== key));
}

export function toggleFavourite(listing: SearchListing): boolean {
  if (isFavourited(listing)) {
    removeFavourite(listing);
    return false;
  }
  addFavourite(listing);
  return true;
}
