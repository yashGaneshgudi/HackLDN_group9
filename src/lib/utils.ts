import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Extract just the price for display (e.g. "£140,000") from strings like "*Guide | £140,000(plus fees)". */
export function formatDisplayPrice(price: string | null | undefined): string {
  if (!price || !price.trim()) return "Price on request";
  const match = price.match(/£\s*[\d,]+(?:\+)?/);
  return match ? match[0].trim() : price.trim();
}
