#!/usr/bin/env python3
"""
Scrape property listings from auctionhouse.co.uk by location and price range.
Locations can be broad (e.g. London, Manchester) or specific: boroughs (e.g. Hackney,
Camden, Westminster), towns, or postcodes / postcode districts (e.g. E1, SW19).

With --evaluate-planning: each listing is evaluated using the Ibex API for planning
permissions within a 500m radius (API maximum). Shows % of decided applications that
were accepted. Requires test.py (Ibex client), ibex_secrets.json, and geopy.
Usage: python auctionhouse_scraper.py --location "Hackney" --min-price 50000 --max-price 200000 --evaluate-planning
"""

import argparse
import json
import os
import re
import shutil
import sys
import time
from typing import List, Optional, Tuple
from urllib.parse import urljoin, urlparse

# UK postcode: 1-2 letters, digit(s), optional letter, space, digit, 2 letters
UK_POSTCODE_RE = re.compile(r"[A-Z]{1,2}[0-9][0-9A-Z]?\s*[0-9][A-Z]{2}", re.IGNORECASE)

import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.auctionhouse.co.uk"
SEARCH_URL = f"{BASE_URL}/auction/search-results"

# Preset max prices the site often uses (for dropdown matching)
PRICE_PRESETS = [
    0, 50000, 75000, 100000, 150000, 200000, 250000, 300000,
    400000, 500000, 750000, 1000000, 1500000, 2000000
]

DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-GB,en;q=0.9",
}


def build_search_params(location: str, min_price: Optional[int], max_price: Optional[int]) -> dict:
    """Build query params for the search. Params are based on common patterns for this site."""
    params = {"searchType": "0"}
    if location and location.strip():
        params["location"] = location.strip()
    if min_price is not None and min_price > 0:
        params["minPrice"] = min_price
    if max_price is not None and max_price > 0:
        params["maxPrice"] = max_price
    return params


# Rate limit: wait between requests (respectful ~1 request per 1.5s)
REQUEST_DELAY_SECONDS = 1.5


def fetch_search_page(location: str, min_price: Optional[int], max_price: Optional[int]) -> requests.Response:
    """Fetch the search results HTML."""
    time.sleep(REQUEST_DELAY_SECONDS)
    params = build_search_params(location, min_price, max_price)
    resp = requests.get(
        SEARCH_URL,
        params=params,
        headers=DEFAULT_HEADERS,
        timeout=30,
    )
    resp.raise_for_status()
    return resp


def parse_price_range(price_text: str) -> Optional[tuple]:
    """Parse min and max price in pounds from strings like '£150,000 - £180,000' or '£275,000+'."""
    if not price_text:
        return None
    numbers = re.findall(r"£\s*([\d,]+)", price_text.replace(" ", ""))
    if not numbers:
        return None
    values = [int(n.replace(",", "")) for n in numbers]
    return (min(values), max(values))


def listing_in_price_range(listing: dict, min_price: Optional[int], max_price: Optional[int]) -> bool:
    """Return True if listing's price falls within the requested range (inclusive)."""
    if min_price is None and max_price is None:
        return True
    parsed = parse_price_range(listing.get("price_text") or "")
    if not parsed:
        return True  # keep if we can't parse price
    low, high = parsed
    if min_price is not None and high < min_price:
        return False
    if max_price is not None and low > max_price:
        return False
    return True


def parse_listings(html: str, base_url: str) -> List[dict]:
    """
    Parse listing cards from the search results page.
    Handles common patterns: property cards, links to /property/ or /auction/, address and price elements.
    """
    soup = BeautifulSoup(html, "lxml")
    listings = []

    # Selectors that often wrap individual listings on property/auction sites
    card_selectors = [
        "article.listing",
        "div.listing",
        "div.property-card",
        "div.search-result",
        "li.listing",
        "div[class*='listing']",
        "div[class*='property']",
        "div[class*='result']",
        "a[href*='/property/']",
        "a[href*='/auction/']",
    ]

    seen_urls = set()

    for selector in card_selectors:
        for el in soup.select(selector):
            # If the element is a link, use it directly
            if el.name == "a":
                link = el.get("href")
            else:
                link_el = el.select_one("a[href*='/property/'], a[href*='/auction/'], a[href*='property'], a[href*='auction']") or el.find("a", href=True)
                link = link_el.get("href") if link_el else None

            if not link or link in seen_urls:
                continue

            full_url = urljoin(base_url, link)
            # Skip non-lot pages (e.g. future-auction-dates, catalogue-request)
            if "/auction/future-auction" in full_url or "/auction/past-auction" in full_url:
                continue
            if "/auction/auction-finance" in full_url or "/auction/catalogue-request" in full_url:
                continue
            if base_url not in full_url or "/property/" not in full_url and "/auction/" not in full_url:
                if "/property/" in link or "/auction/" in link or "property" in link or "auction" in link:
                    full_url = urljoin(base_url, link)
                else:
                    continue
            # Must be a lot page (has /lot/ or path like /london/auction/lot/123)
            if "/lot/" not in full_url and "/property/" not in full_url:
                continue

            seen_urls.add(link)

            # Try to get title/address
            title_el = (
                el.select_one("[class*='title'], [class*='address'], h2, h3, .heading") or
                el.find("a")
            )
            title = title_el.get_text(strip=True) if title_el else ""

            # Try to get price (guide price, etc.)
            price_el = el.select_one("[class*='price'], [class*='guide'], [class*='bid']") or el.find(string=re.compile(r"£[\d,]+"))
            if price_el:
                price_text = price_el.get_text(strip=True) if hasattr(price_el, "get_text") else str(price_el)
            else:
                price_text = ""

            listings.append({
                "url": full_url,
                "title": title or "Property listing",
                "price_text": price_text,
            })

    # Fallback: find all links to property/auction lot pages
    if not listings:
        for a in soup.find_all("a", href=True):
            href = a.get("href", "")
            if "/lot/" not in href and "/property/" not in href:
                continue
            if "future-auction" in href or "past-auction" in href or "catalogue-request" in href or "auction-finance" in href:
                continue
            full_url = urljoin(base_url, href)
            if full_url in seen_urls:
                continue
            seen_urls.add(full_url)
            listings.append({
                "url": full_url,
                "title": a.get_text(strip=True) or "Property listing",
                "price_text": "",
            })

    return listings


def is_listing_buyable(listing: dict) -> bool:
    """True if the listing appears available to buy/bid on today (has guide price; not sold/withdrawn/postponed)."""
    pt = (listing.get("price_text") or "").strip()
    if not pt:
        return False  # no price info, assume not currently buyable
    pt_lower = pt.lower()
    not_available = ("sold prior", "sold after", "withdrawn", "postponed")
    if any(x in pt_lower for x in not_available):
        return False
    if pt_lower.startswith("sold"):
        return False
    # Guide price or current bid = available to bid on
    if "guide" in pt_lower and "£" in pt:
        return True
    if "£" in pt:
        return True
    return False


def listing_matches_location(listing: dict, location: str) -> bool:
    """True if the listing's title/address contains the location (case-insensitive). Supports boroughs and postcodes."""
    if not location or not location.strip():
        return True
    loc = location.strip().upper()
    title = (listing.get("title") or "").upper()
    # Direct substring: "Hackney" in "Flat 5, Well Street, Hackney, London"
    if loc in title:
        return True
    # Postcode district: "E1" matches "E1 3JU", "E1 2ES" but not "E10"
    if len(loc) <= 4 and loc.isalnum():
        if re.search(r"\b" + re.escape(loc) + r"\b", title):
            return True
    return False


def _listing_to_json(lst: dict) -> dict:
    """Build a JSON-serializable dict for one listing (address, postcode, price, url, planning rating)."""
    title = (lst.get("title") or "").strip()
    price_text = (lst.get("price_text") or "").strip()
    postcode_match = UK_POSTCODE_RE.search(title)
    postcode = postcode_match.group(0).strip() if postcode_match else None
    plus_fees = "plus fees" in price_text.lower()
    total = lst.get("planning_total_decided", 0)
    accepted = lst.get("planning_accepted_count", 0)
    pct = lst.get("planning_acceptance_pct")
    out = {
        "address": title or None,
        "postcode": postcode,
        "price": price_text or None,
        "plus_fees": plus_fees,
        "url": lst.get("url"),
        "rating_percentage": round(pct, 1) if pct is not None else None,
        "rating_ratio": f"{accepted}/{total}" if total > 0 else None,
        "rating_error": lst.get("planning_error"),
        "no_of_images": lst.get("no_of_images"),
    }
    if lst.get("inferred_floor_plan_file"):
        out["inferred_floor_plan"] = lst.get("inferred_floor_plan_file")
    return out


def _write_top3_json(listings: List[dict]) -> None:
    """Write top3.json with location info for the given listings."""
    data = {"count": len(listings), "listings": [_listing_to_json(lst) for lst in listings]}
    outpath = os.path.abspath("top3.json")
    with open(outpath, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print(f"top3.json saved at: {outpath}")


def run(
    location: str,
    min_price: Optional[int],
    max_price: Optional[int],
    buyable_only: bool = True,
) -> List[dict]:
    """Run the scraper and return list of listing dicts, filtered by location, price range, and availability."""
    resp = fetch_search_page(location, min_price, max_price)
    listings = parse_listings(resp.text, BASE_URL)
    if location and location.strip():
        listings = [lst for lst in listings if listing_matches_location(lst, location)]
    if min_price is not None or max_price is not None:
        listings = [lst for lst in listings if listing_in_price_range(lst, min_price, max_price)]
    if buyable_only:
        listings = [lst for lst in listings if is_listing_buyable(lst)]
    return listings


# --- Planning permission evaluation (Ibex API + geocoding) ---
# Ibex API accepts max radius 500m; we use that (user asked for 5 miles but API limits apply)
PLANNING_RADIUS_M = 500
# Normalised decisions that count as "accepted" (case-insensitive match)
PLANNING_ACCEPTED_KEYWORDS = ("approv", "grant", "permitted", "full permission", "outline permission")
# Rating threshold: we treat this % or above as a strong planning approval rate
PLANNING_OPTIMAL_PCT = 80.0


def _extract_postcode_outward(postcode: Optional[str]) -> Optional[str]:
    """
    Extract the outward (district) part of a UK postcode, e.g. "M16" from "M16 9LR",
    "BB4" from "BB4 6NP". This gives a rough area location even when the full
    postcode doesn't geocode.
    """
    if not postcode:
        return None
    pc = postcode.strip().upper()
    m = re.match(r"^([A-Z]{1,2}[0-9][0-9A-Z]?)", pc)
    return m.group(1) if m else None


def _normalise_address_for_geocoding(address: str) -> str:
    """
    Strip auction-specific noise from an address so Nominatim has a better
    chance: remove 'Lot N', leading punctuation, guide prices, and 'plus fees'.
    """
    s = (address or "").strip()
    s = re.sub(r"(?i)^lot\s+\d+\s*[:\-–—]?\s*", "", s)
    s = re.sub(r"(?i)\*?guide\b.*", "", s)
    s = re.sub(r"(?i)\(?\s*plus\s+fees\s*\)?", "", s)
    s = re.sub(r"£[\d,]+\+?", "", s)
    s = re.sub(r"\s{2,}", " ", s).strip(" ,;:-–—")
    return s


def _geocode_address(address: str, postcode: Optional[str] = None):
    """
    Return (latitude, longitude) or None. Uses Nominatim (1 req/s).

    Tries multiple strategies so we almost always get a rough location:
      1. Full postcode (e.g. "BB4 6NP, UK") — most reliable.
      2. Full address cleaned of auction noise.
      3. Outward postcode code (e.g. "M16, UK") — coarser but still useful.
      4. Town/city extracted from the comma-separated address parts.
    """
    try:
        from geopy.geocoders import Nominatim
        from geopy.exc import GeocoderTimedOut, GeocoderServiceError
    except ImportError:
        return None

    geolocator = Nominatim(user_agent="auctionhouse_scraper/1.0", timeout=10)

    def _try_geocode(query: str):
        try:
            loc = geolocator.geocode(query)
            if loc:
                return (loc.latitude, loc.longitude)
        except (GeocoderTimedOut, GeocoderServiceError, Exception):
            pass
        return None

    # 1. Full postcode
    if postcode and postcode.strip():
        result = _try_geocode(f"{postcode.strip()}, UK")
        if result:
            return result

    # 2. Cleaned full address
    clean = _normalise_address_for_geocoding(address)
    if clean:
        result = _try_geocode(f"{clean}, UK")
        if result:
            return result

    # 3. Outward postcode (district level, e.g. "M16")
    outward = _extract_postcode_outward(postcode)
    if outward:
        result = _try_geocode(f"{outward}, UK")
        if result:
            return result

    # 4. Town/city fallback: walk comma-separated parts from the end (skip
    #    the postcode itself) and try each as a place name.
    parts = [p.strip() for p in clean.split(",") if p.strip()]
    for part in reversed(parts):
        if UK_POSTCODE_RE.search(part):
            continue
        if len(part) < 3:
            continue
        result = _try_geocode(f"{part}, UK")
        if result:
            return result

    return None


def _get_planning_acceptance(lat: float, lon: float) -> dict:
    """
    Call Ibex API: search within PLANNING_RADIUS_M (500m; API max), return accepted % of decided applications.
    Returns dict: accepted_pct (0-100 or None), total_decided, accepted_count, error (if any).
    """
    try:
        import test as ibex_client
        ibex_search = ibex_client.search
    except ImportError:
        return {"accepted_pct": None, "total_decided": 0, "accepted_count": 0, "error": "Ibex client (test.py) not found"}
    try:
        result = ibex_search(
            latitude=lat,
            longitude=lon,
            radius_m=PLANNING_RADIUS_M,
            page_size=500,
        )
    except Exception as e:
        return {"accepted_pct": None, "total_decided": 0, "accepted_count": 0, "error": str(e)}
    apps = result if isinstance(result, list) else result.get("results", result.get("applications", []))
    if not isinstance(apps, list):
        apps = []
    total_decided = 0
    accepted_count = 0
    for app in apps:
        nd = (app.get("normalised_decision") or app.get("raw_decision") or "").strip()
        if not nd:
            continue
        total_decided += 1
        nd_lower = nd.lower()
        if any(kw in nd_lower for kw in PLANNING_ACCEPTED_KEYWORDS):
            accepted_count += 1
    if total_decided == 0:
        return {"accepted_pct": None, "total_decided": 0, "accepted_count": 0, "error": None}
    pct = round(100.0 * accepted_count / total_decided, 1)
    return {"accepted_pct": pct, "total_decided": total_decided, "accepted_count": accepted_count, "error": None}


def evaluate_planning_for_listings(listings: List[dict]) -> List[dict]:
    """
    For each listing, geocode address, then get planning acceptance % within 500m (Ibex API max radius).
    Adds planning_acceptance_pct, planning_total_decided, planning_accepted_count, planning_error to each listing.
    """
    try:
        from geopy.geocoders import Nominatim
    except ImportError:
        for lst in listings:
            lst["planning_acceptance_pct"] = None
            lst["planning_total_decided"] = 0
            lst["planning_accepted_count"] = 0
            lst["planning_error"] = "geopy not installed"
        return listings
    # Lenient postcode pattern: handles missing/extra spaces, partial postcodes
    lenient_pc_re = re.compile(
        r"[A-Z]{1,2}\s*[0-9][0-9A-Z]?\s*[0-9]?\s*[A-Z]{0,2}", re.IGNORECASE
    )

    for lst in listings:
        address = lst.get("title") or ""
        postcode_match = UK_POSTCODE_RE.search(address)
        postcode = postcode_match.group(0).strip() if postcode_match else None

        if not postcode:
            lenient_match = lenient_pc_re.search(address)
            candidate = lenient_match.group(0).strip() if lenient_match else None
            if candidate and len(candidate) >= 3:
                postcode = candidate

        coords = _geocode_address(address, postcode=postcode)
        time.sleep(1)  # Nominatim: 1 request per second
        if coords is None:
            lst["planning_acceptance_pct"] = None
            lst["planning_total_decided"] = 0
            lst["planning_accepted_count"] = 0
            lst["planning_error"] = "Could not geocode address"
            continue
        lat, lon = coords
        stats = _get_planning_acceptance(lat, lon)
        lst["planning_acceptance_pct"] = stats.get("accepted_pct")
        lst["planning_total_decided"] = stats.get("total_decided", 0)
        lst["planning_accepted_count"] = stats.get("accepted_count", 0)
        lst["planning_error"] = stats.get("error")
        time.sleep(0.5)  # gentle rate limit for Ibex
    return listings


# --- Scrape floor plans and images from lot detail pages ---
MEDIA_REQUEST_DELAY = 1.5  # seconds between lot page fetches


def _get_lot_page(lot_url: str) -> Optional[str]:
    """Fetch lot detail page HTML. Returns None on failure."""
    try:
        time.sleep(MEDIA_REQUEST_DELAY)
        resp = requests.get(lot_url, headers=DEFAULT_HEADERS, timeout=30)
        resp.raise_for_status()
        return resp.text
    except Exception:
        return None


# CDN / asset hostnames used by auction sites for lot images (so we don't exclude them by netloc)
ALLOWED_IMAGE_HOSTS = (
    "auctionhouse.co.uk",
    "eigpropertyauctions.co.uk",
    "cdn.eigpropertyauctions.co.uk",
)


def _resolve_img_src(img, lot_image_only: bool = False) -> Optional[str]:
    """Get image URL from img tag (src, data-src, data-srcset). If lot_image_only, require /lot-image/ in URL."""
    for attr in ("src", "data-src"):
        src = (img.get(attr) or "").strip()
        if not src or src.startswith("data:"):
            continue
        if lot_image_only and "/lot-image/" not in src and "lot-image" not in src:
            continue
        return src
    srcset = (img.get("data-srcset") or img.get("srcset") or "").strip()
    if srcset:
        first = srcset.split(",")[0].strip().split()[0]
        if first and not first.startswith("data:"):
            if not lot_image_only or "/lot-image/" in first or "lot-image" in first:
                return first
    return None


def _url_from_allowed_host(full_url: str, allowed_hosts: tuple) -> bool:
    """True if full_url's host is one of the allowed hosts (e.g. page site or CDN)."""
    try:
        host = urlparse(full_url).netloc.lower()
        if not host:
            return False
        return any(h in host or host in h for h in allowed_hosts)
    except Exception:
        return False


def _img_is_floor_plan(img, full_url: str, base: str) -> bool:
    """True if this image should be classified as a floor plan (container, URL, or alt text)."""
    url_lower = full_url.lower()
    if "floorplan" in url_lower or "floor-plan" in url_lower or "floor_plan" in url_lower:
        return True
    alt = (img.get("alt") or "").lower()
    if "floor plan" in alt or "floorplan" in alt:
        return True
    parent = img.parent
    for _ in range(15):
        if parent is None:
            break
        if getattr(parent, "name", None) == "div":
            cls = str(parent.get("class") or "").lower()
            pid = str(parent.get("id") or "").lower()
            if "floorplan" in cls or "floor-plan" in cls or pid in ("floorplanmodal", "floor-plan"):
                return True
        parent = getattr(parent, "parent", None)
    return False


def _image_id_from_url(url: str) -> Optional[str]:
    """
    Extract a canonical image identifier from a CDN URL so we can deduplicate
    across _web_medium, _web_small, and query-string variants.
    E.g. '.../auction/0/2487619_web_medium?v=...' -> '2487619'
    """
    path = urlparse(url).path
    basename = path.rsplit("/", 1)[-1] if "/" in path else path
    for suffix in ("_web_medium", "_web_small", "_web_large", "_web_thumb"):
        basename = basename.replace(suffix, "")
    return basename or None


def _clean_url(url: str) -> str:
    """Strip the cache-buster query string that contains spaces and causes 400 errors."""
    return url.split("?")[0]


def _parse_lot_media(html: str, page_url: str) -> Tuple[List[str], List[str]]:
    """
    Parse lot detail page for ALL property images and floor plan image URLs.
    - Collects every image from .carousel-inner .item (all slides).
    - Deduplicates by image ID so _web_medium and _web_small of the same
      image are not counted twice; prefers _web_medium for higher quality.
    - Strips broken query strings (spaces in ?v= params) that cause 400 errors.
    - Filters out brand logos, social icons, and other non-property images.
    - Classifies floor plans and separates from property images.
    Returns (list of property image URLs, list of floor plan URLs).
    """
    soup = BeautifulSoup(html, "lxml")
    parsed = urlparse(page_url)
    base = f"{parsed.scheme}://{parsed.netloc}"
    skip_domains = ("facebook.com", "twitter.com", "youtube.com", "instagram.com", "linkedin.com")
    skip_in_src = ("logo", "icon", "avatar", "sprite", "pixel", "1x1", "placeholder", "/brands/")

    def is_allowed(full: str) -> bool:
        if any(s in full for s in skip_domains):
            return False
        if not _url_from_allowed_host(full, ALLOWED_IMAGE_HOSTS):
            return False
        src_lower = full.lower()
        if any(s in src_lower for s in skip_in_src):
            return False
        return True

    def is_medium_quality(url: str) -> bool:
        return "_web_medium" in url or "_web_large" in url

    # 1) Collect ALL carousel images in order (every .item), deduplicating by image ID
    carousel_urls: List[str] = []
    carousel_ids_seen: set = set()
    carousel_inner = soup.select_one(".carousel-inner")
    if carousel_inner:
        items = carousel_inner.select(".item")
        for item in items:
            img = item.find("img")
            if not img:
                continue
            src = _resolve_img_src(img, lot_image_only=False)
            if not src:
                continue
            full = _clean_url(urljoin(base, src))
            if not is_allowed(full):
                continue
            img_id = _image_id_from_url(full)
            if img_id in carousel_ids_seen:
                continue
            carousel_ids_seen.add(img_id)
            if is_medium_quality(full):
                carousel_urls.append(full)
            else:
                medium_url = full.replace("_web_small", "_web_medium").replace("_web_thumb", "_web_medium")
                carousel_urls.append(medium_url)

    # 2) Collect floor plan images
    floor_plan_urls: List[str] = []
    fp_ids_seen: set = set()
    for container in soup.select(".floorplan-modal, [class*='floorplan'], #FloorplanModal"):
        for img in container.find_all("img"):
            src = _resolve_img_src(img, lot_image_only=False)
            if not src:
                continue
            full = _clean_url(urljoin(base, src))
            if not is_allowed(full):
                continue
            img_id = _image_id_from_url(full)
            if img_id not in fp_ids_seen:
                fp_ids_seen.add(img_id)
                floor_plan_urls.append(full)
    for img in soup.find_all("img"):
        src = _resolve_img_src(img, lot_image_only=False)
        if not src:
            continue
        full = _clean_url(urljoin(base, src))
        if not is_allowed(full):
            continue
        if _img_is_floor_plan(img, full, base):
            img_id = _image_id_from_url(full)
            if img_id not in fp_ids_seen:
                fp_ids_seen.add(img_id)
                floor_plan_urls.append(full)

    fp_id_set = set(_image_id_from_url(f) for f in floor_plan_urls)

    # 3) Collect every content image from the whole page, dedup by image ID
    all_content: List[str] = []
    all_ids_seen: set = set()
    for img in soup.find_all("img"):
        src = _resolve_img_src(img, lot_image_only=False)
        if not src:
            continue
        full = _clean_url(urljoin(base, src))
        if not is_allowed(full):
            continue
        img_id = _image_id_from_url(full)
        if img_id in fp_id_set or img_id in all_ids_seen:
            continue
        all_ids_seen.add(img_id)
        if is_medium_quality(full):
            all_content.append(full)
        else:
            medium_url = full.replace("_web_small", "_web_medium").replace("_web_thumb", "_web_medium")
            all_content.append(medium_url)

    # 4) Property images: prefer carousel order, then append any extra from full page
    carousel_id_set = set(_image_id_from_url(u) for u in carousel_urls)
    image_urls: List[str] = []
    for url in carousel_urls:
        if _image_id_from_url(url) not in fp_id_set:
            image_urls.append(url)
    for url in all_content:
        if _image_id_from_url(url) in carousel_id_set:
            continue
        image_urls.append(url)

    return (image_urls, floor_plan_urls)


def _download_url(url: str, path: str) -> bool:
    """Download URL to path. Returns True on success."""
    try:
        time.sleep(0.3)
        resp = requests.get(url, headers=DEFAULT_HEADERS, timeout=30, stream=True)
        resp.raise_for_status()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            for chunk in resp.iter_content(chunk_size=8192):
                if chunk:
                    f.write(chunk)
        return True
    except Exception:
        return False


def _bw_pixel_ratio(image_path: str) -> float:
    """
    Return the fraction of pixels that are near-black or near-white (grayscale
    values < 40 or > 215). Floor plans are predominantly black lines on white
    backgrounds, so this ratio will be very high (typically > 0.7) for floor
    plans and much lower for photographs.
    """
    try:
        from PIL import Image
    except ImportError:
        return 0.0
    try:
        with Image.open(image_path) as im:
            im.load()
            gray = im.convert("L")
            pixels = list(gray.getdata())
            if not pixels:
                return 0.0
            if len(pixels) > 20000:
                pixels = pixels[:: max(1, len(pixels) // 20000)]
            bw_count = sum(1 for p in pixels if p < 40 or p > 215)
            return bw_count / len(pixels)
    except Exception:
        return 0.0


# Threshold: images with >= 70% near-black/near-white pixels are classified as floor plans
BW_FLOOR_PLAN_THRESHOLD = 0.70


def _infer_floor_plan_from_images(images_dir: str) -> Optional[Tuple[str, str]]:
    """
    When HTML doesn't identify a floor plan, pick the image with the highest
    black-and-white pixel ratio. Floor plans are line drawings on white
    backgrounds, so they consist mostly of near-black and near-white pixels.
    Only selects an image if it exceeds BW_FLOOR_PLAN_THRESHOLD (70%).
    Returns (source_path, suggested_ext) or None.
    """
    if not os.path.isdir(images_dir):
        return None
    candidates = []
    for fname in sorted(os.listdir(images_dir)):
        path = os.path.join(images_dir, fname)
        if not os.path.isfile(path) or not fname.lower().endswith((".jpg", ".jpeg", ".png", ".gif", ".webp")):
            continue
        ratio = _bw_pixel_ratio(path)
        ext = "png" if fname.lower().endswith(".png") else "jpg"
        candidates.append((ratio, path, ext))
        print(f"       > {fname}: B/W ratio = {ratio:.1%}")
    if not candidates:
        return None
    candidates.sort(key=lambda x: -x[0])
    best_ratio, best_path, best_ext = candidates[0]
    if best_ratio < BW_FLOOR_PLAN_THRESHOLD:
        print(f"       No image exceeds {BW_FLOOR_PLAN_THRESHOLD:.0%} B/W threshold (best: {best_ratio:.1%})")
        return None
    return (best_path, best_ext)


def scrape_and_save_top_listings_media(listings: List[dict], top_n: int, output_dir: str = "scraped_media") -> None:
    """
    For the first top_n listings, fetch their lot page, parse images and floor plans,
    and save to output_dir/top_{n}/1/, 2/, 3/ (each folder cleared before saving).
    Processes every listing in the list so all locations get their images scraped.
    When the HTML does not identify a floor plan, infers the most likely image and saves it as floor plan.
    """
    to_process = list(listings[:top_n])
    base_dir = os.path.join(output_dir, f"top_{top_n}")
    # Clear entire base dir so no stale images/floor plans from previous runs
    if os.path.isdir(base_dir):
        shutil.rmtree(base_dir)
    os.makedirs(base_dir, exist_ok=True)

    for i, lst in enumerate(to_process, 1):
        listing_dir = os.path.join(base_dir, str(i))
        images_dir = os.path.join(listing_dir, "images")
        os.makedirs(images_dir, exist_ok=True)
        lot_url = lst.get("url") or ""
        print(f"  [{i}/{len(to_process)}] {lst.get('title', '')[:60]}...")
        html = _get_lot_page(lot_url)
        if not html:
            print(f"       Error: Could not fetch lot page; skipping media.")
            continue
        image_urls, floor_plan_urls = _parse_lot_media(html, lot_url)
        lst["no_of_images"] = len(image_urls)

        if not image_urls:
            print(f"       Error: No images found for this property.")
        if not floor_plan_urls:
            print(f"       No floor plan identified in HTML (will infer from images if any).")

        saved = 0
        for j, img_url in enumerate(image_urls):
            ext = "jpg" if ".jpg" in img_url or "jpeg" in img_url else "png" if ".png" in img_url else "jpg"
            path = os.path.join(images_dir, f"image_{j+1}.{ext}")
            if _download_url(img_url, path):
                saved += 1
            else:
                print(f"       Warning: Failed to download image {j + 1}: {img_url[:80]}...")
        for j, fp_url in enumerate(floor_plan_urls):
            ext = "jpg" if ".jpg" in fp_url or "jpeg" in fp_url else "png" if ".png" in fp_url else "png"
            fp_name = f"floor_plan_{i}_{j+1}.{ext}" if len(floor_plan_urls) > 1 else f"floor_plan_{i}.{ext}"
            path = os.path.join(listing_dir, fp_name)
            if _download_url(fp_url, path):
                saved += 1
            else:
                print(f"       Warning: Failed to download floor plan {j + 1}: {fp_url[:80]}...")

        # When HTML did not identify a floor plan, infer which image is the floor plan
        if not floor_plan_urls and os.path.isdir(images_dir) and os.listdir(images_dir):
            inferred = _infer_floor_plan_from_images(images_dir)
            if inferred:
                src_path, ext = inferred
                fp_path = os.path.join(listing_dir, f"floor_plan_{i}_inferred.{ext}")
                try:
                    shutil.copy2(src_path, fp_path)
                    saved += 1
                    base_name = os.path.basename(src_path)
                    lst["inferred_floor_plan_file"] = base_name  # record which image was chosen
                    print(f"       Inferred floor plan: {base_name} (saved as {os.path.basename(fp_path)})")
                except Exception as e:
                    print(f"       Warning: Could not copy inferred floor plan: {e}")

        print(f"       Saved {saved} file(s) to {listing_dir}")


def main():
    parser = argparse.ArgumentParser(
        description="Scrape auctionhouse.co.uk for properties by location and price range."
    )
    parser.add_argument(
        "--location", "-l",
        type=str,
        default="",
        help="Location: borough (e.g. Hackney, Camden), town, region, or postcode/district (e.g. SW19, E1).",
    )
    parser.add_argument(
        "--min-price", "-n",
        type=int,
        default=None,
        metavar="POUNDS",
        help="Minimum price in pounds (e.g. 50000).",
    )
    parser.add_argument(
        "--max-price", "-x",
        type=int,
        default=None,
        metavar="POUNDS",
        help="Maximum price in pounds (e.g. 200000).",
    )
    parser.add_argument(
        "--include-unavailable",
        action="store_true",
        help="Include sold, withdrawn, postponed and other non-buyable listings (default: only show buyable).",
    )
    parser.add_argument(
        "--evaluate-planning",
        action="store_true",
        help="Evaluate each location with Ibex: planning permission acceptance %% within 500m radius (API max).",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        metavar="N",
        help="Maximum number of listings to return (useful with --evaluate-planning to reduce API calls).",
    )
    parser.add_argument(
        "--scrape-top",
        type=int,
        default=0,
        metavar="N",
        help="Scrape floor plans and images from the top N listings into scraped_media/top_N/ (e.g. 3).",
    )
    parser.add_argument(
        "--output", "-o",
        type=str,
        default=None,
        metavar="FILE",
        help="Write top 3 to a JSON file (address, postcode, price, plus_fees, url, rating_percentage, rating_ratio).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print all results as JSON to stdout.",
    )
    args = parser.parse_args()

    try:
        listings = run(
            args.location,
            args.min_price,
            args.max_price,
            buyable_only=not args.include_unavailable,
        )
    except requests.RequestException as e:
        print("Request failed:", e, file=sys.stderr)
        sys.exit(1)

    if args.limit is not None and args.limit > 0:
        listings = listings[: args.limit]

    if not listings:
        print("No listings found. The site may use JavaScript to load results; try running with a browser automation tool (e.g. Playwright).")
        return

    # Scrape images/floor plans BEFORE planning evaluation so media is always saved
    if args.scrape_top > 0:
        def _scrapable_url(url: str) -> bool:
            u = (url or "").lower()
            return "auctionhouse.co.uk" in u and ("/lot/" in u or "/property/" in u)
        scrapable_listings = [lst for lst in listings if _scrapable_url(lst.get("url") or "")]
        to_scrape = scrapable_listings[: args.scrape_top]
        if not to_scrape:
            print("Scrape-top: No listings have auctionhouse.co.uk /auction/lot/ URLs. Skipping media scrape.")
        else:
            n_locations = len(to_scrape)
            base_dir = os.path.join("scraped_media", f"top_{args.scrape_top}")
            if os.path.isdir(base_dir):
                shutil.rmtree(base_dir)
                print(f"Cleared existing scraped media in {base_dir}.")
            print(f"Scraping floor plans and images for all {n_locations} location(s)...")
            scrape_and_save_top_listings_media(to_scrape, n_locations)
        print()

    if args.evaluate_planning and listings:
        print(
            "Planning filter: rating = (accepted / submitted) within 500m.\n"
            "  Submitted = applications with a decided outcome (normalised_decision or raw_decision).\n"
            "  Accepted = decision text contains: approv, grant, permitted, full permission, outline permission.\n"
            f"  Optimal = {int(PLANNING_OPTIMAL_PCT)}% or above (strong approval rate).\n"
        )
        try:
            listings = evaluate_planning_for_listings(listings)
        except Exception as e:
            print("Planning evaluation failed:", e, file=sys.stderr)

    if args.json:
        print(json.dumps(listings, indent=2))
        return

    # Check if any listing had planning data (for --evaluate-planning)
    any_planning_data = False
    if args.evaluate_planning:
        for lst in listings:
            if lst.get("planning_total_decided", 0) > 0:
                any_planning_data = True
                break
        if not any_planning_data:
            print("No locations with planning permission data within the search radius (500m; Ibex API max).\n")

    top = listings[:3]

    if args.scrape_top > 0:
        _write_top3_json(top)

    if args.output:
        data = {"count": len(top), "listings": [_listing_to_json(lst) for lst in top]}
        outpath = os.path.abspath(args.output)
        with open(outpath, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        print(f"JSON file saved at: {outpath}")
        return

    print(f"Top {len(top)} (of {len(listings)} found) — address, price, rating, URL:\n")
    for i, lst in enumerate(top, 1):
        rating_str = ""
        if args.evaluate_planning:
            total = lst.get("planning_total_decided", 0)
            pct = lst.get("planning_acceptance_pct")
            err = lst.get("planning_error")
            if err:
                rating_str = f" | Rating: —"
            elif total == 0:
                rating_str = f" | Rating: —"
            else:
                accepted = lst.get("planning_accepted_count", 0)
                opt = " [optimal]" if pct is not None and pct >= PLANNING_OPTIMAL_PCT else ""
                rating_str = f" | Rating: {accepted}/{total} ({pct}%){opt}"
        price = (lst.get("price_text") or "").strip()
        print(f"{i}. {lst['title']}")
        print(f"   Price: {price or '—'}{rating_str}")
        print(f"   URL: {lst['url']}\n")


if __name__ == "__main__":
    main()
