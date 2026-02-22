#!/usr/bin/env python3
"""
Flask API server that bridges the React frontend to the auction house scraper
and Ibex planning permission API.

Endpoints:
  POST /api/search   — accepts {location, minPrice, maxPrice}, returns top 3
                        ranked listings with planning data, images, and floor plans.
  GET  /api/media/<path> — serves scraped images/floor plans.
"""

import base64
import csv
import json
import os
import sys
import threading
import time
from collections import defaultdict
from io import BytesIO
from typing import List, Optional

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from openai import OpenAI

import auctionhouse_scraper as scraper

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

MEDIA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scraped_media")
TOP_N = 3

CSV_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "landPropertyData.csv")
RENT_CSV_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rent_stats.csv")
PROPERTY_TYPE_LABELS = {"D": "Detached", "S": "Semi-Detached", "T": "Terraced", "F": "Flat", "O": "Other"}

# Only these planning categories are shown in the breakdown (specific, actionable for homeowners).
# Excludes vague / non-actionable: Other, Unknown, Signage, Telecoms, Commercial Fit-Out, Mixed-Use.
PLANNING_BREAKDOWN_ALLOWED_CATEGORIES = frozenset({
    "Rear Extension", "Side Extension", "Front Extension / Porch", "Loft Conversion",
    "Garage Conversion", "Garage / Carport Build", "Kitchen Renovation", "Bathroom Renovation",
    "Internal Alterations", "Roof Alterations", "Conservatory / Orangery", "Outbuilding / Garden Room",
    "Dropped Kerb / Driveway", "Boundary Wall / Fencing", "Tree Works", "Solar Panels / Renewables",
    "Window / Door Replacement", "Demolition", "New Build Dwelling", "Subdivision / Flats Conversion",
    "Change of Use", "Listed Building Consent",
})

_price_cache: dict | None = None
_cache_lock = threading.Lock()

# ── Rent statistics from ONS Private Rental Market Statistics CSV ──

_rent_cache: dict | None = None
_rent_lock = threading.Lock()

_RENT_TABLE_OFFSETS = {
    "Room":              "Table2.1: Table 1",
    "Studio":            "Table2.2: Table 1",
    "One Bedroom":       "Table2.3: Table 1",
    "Two Bedrooms":      "Table2.4: Table 1",
    "Three Bedrooms":    "Table2.5: Table 1",
    "Four+ Bedrooms":    "Table2.6: Table 1",
    "All":               "Table2.7: Table 1",
}


def _parse_rent_value(s: str) -> Optional[int]:
    """Parse a value like '1,200' or '508' into an int, or None if missing."""
    s = s.strip().replace(",", "").replace('"', "")
    if not s or s == "-":
        return None
    try:
        return int(s)
    except ValueError:
        return None


def _load_rent_index() -> dict:
    """
    Build an in-memory index:  area_name_upper -> { "Room": {...}, "One Bedroom": {...}, ... , "All": {...} }
    Each sub-dict has keys: count, mean, lower_quartile, median, upper_quartile.
    Also indexes by area_code (e.g. E08000037).
    """
    global _rent_cache
    with _rent_lock:
        if _rent_cache is not None:
            return _rent_cache

        print("[RENTS] Loading rent_stats.csv into memory...")
        t0 = time.time()

        if not os.path.isfile(RENT_CSV_PATH):
            print("[RENTS] rent_stats.csv not found, skipping.")
            _rent_cache = {}
            return _rent_cache

        with open(RENT_CSV_PATH, "r", encoding="utf-8-sig") as f:
            raw_lines = f.readlines()

        index: dict[str, dict] = {}

        for category, marker in _RENT_TABLE_OFFSETS.items():
            start = None
            for i, line in enumerate(raw_lines):
                if line.strip().startswith(marker):
                    start = i
                    break
            if start is None:
                continue

            for j in range(start + 1, min(start + 500, len(raw_lines))):
                line = raw_lines[j]
                row = list(csv.reader([line]))[0]
                if len(row) < 8:
                    if "Source:" in line:
                        break
                    continue

                area_code = row[2].strip()
                if not area_code.startswith("E") or len(area_code) != 9:
                    if "Source:" in line:
                        break
                    continue

                area_name = row[3].strip()
                count_val = _parse_rent_value(row[4])
                mean_val = _parse_rent_value(row[5])
                lq_val = _parse_rent_value(row[6])
                med_val = _parse_rent_value(row[7])
                uq_val = _parse_rent_value(row[8]) if len(row) > 8 else None

                if mean_val is None:
                    continue

                entry = {
                    "count": count_val,
                    "mean": mean_val,
                    "lower_quartile": lq_val,
                    "median": med_val,
                    "upper_quartile": uq_val,
                }

                name_key = area_name.upper()
                if name_key not in index:
                    index[name_key] = {"area_code": area_code, "area_name": area_name}
                index[name_key][category] = entry

                if area_code not in index:
                    index[area_code] = index[name_key]

        _rent_cache = index
        print(f"[RENTS] Loaded {len(index)} areas in {time.time() - t0:.2f}s")
        return _rent_cache


def _load_price_index() -> dict:
    """Build an in-memory index of prices keyed by postcode district and sector."""
    global _price_cache
    with _cache_lock:
        if _price_cache is not None:
            return _price_cache

        print("[PRICES] Loading landPropertyData.csv into memory...")
        t0 = time.time()
        index: dict = {}

        with open(CSV_PATH, "r", encoding="utf-8", errors="replace") as f:
            reader = csv.reader(f)
            for row in reader:
                if len(row) < 5:
                    continue
                try:
                    price = int(row[1].strip().strip('"'))
                except (ValueError, IndexError):
                    continue
                postcode = row[3].strip().strip('"').upper()
                prop_type = row[4].strip().strip('"')
                if not postcode or price <= 0:
                    continue

                parts = postcode.split()
                if len(parts) < 2:
                    continue
                district = parts[0]
                sector = district + " " + parts[1][0]

                for key in (district, sector, postcode):
                    if key not in index:
                        index[key] = []
                    index[key].append((price, prop_type))

        _price_cache = index
        elapsed = time.time() - t0
        print(f"[PRICES] Loaded {len(index)} postcode keys in {elapsed:.1f}s")
        return _price_cache


def _compute_price_stats(entries: list[tuple[int, str]]) -> dict:
    """Compute stats from a list of (price, property_type) tuples."""
    prices = [p for p, _ in entries]
    prices.sort()
    n = len(prices)
    avg = sum(prices) / n
    median = prices[n // 2] if n % 2 else (prices[n // 2 - 1] + prices[n // 2]) / 2

    by_type: dict[str, list[int]] = defaultdict(list)
    for p, t in entries:
        by_type[t].append(p)

    type_breakdown = []
    for code in sorted(by_type.keys()):
        tp = by_type[code]
        tp.sort()
        tn = len(tp)
        t_med = tp[tn // 2] if tn % 2 else (tp[tn // 2 - 1] + tp[tn // 2]) / 2
        type_breakdown.append({
            "type": PROPERTY_TYPE_LABELS.get(code, code),
            "code": code,
            "count": tn,
            "avgPrice": round(sum(tp) / tn),
            "medianPrice": round(t_med),
            "minPrice": tp[0],
            "maxPrice": tp[-1],
        })

    return {
        "count": n,
        "avgPrice": round(avg),
        "medianPrice": round(median),
        "minPrice": prices[0],
        "maxPrice": prices[-1],
        "byType": type_breakdown,
    }


def _encode_image_to_base64(filepath: str) -> Optional[str]:
    """Read an image file and return a data URI string."""
    if not os.path.isfile(filepath):
        return None
    ext = os.path.splitext(filepath)[1].lower()
    mime_map = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".webp": "image/webp",
    }
    mime = mime_map.get(ext, "image/jpeg")
    try:
        with open(filepath, "rb") as f:
            data = base64.b64encode(f.read()).decode("ascii")
        return f"data:{mime};base64,{data}"
    except Exception:
        return None


def _collect_media_for_listing(listing_dir: str) -> dict:
    """Collect images and floor plan from a listing's scraped media directory."""
    images = []
    floor_plans = []

    if not os.path.isdir(listing_dir):
        return {"images": images, "floor_plans": floor_plans}

    images_dir = os.path.join(listing_dir, "images")
    if os.path.isdir(images_dir):
        for fname in sorted(os.listdir(images_dir)):
            fpath = os.path.join(images_dir, fname)
            if os.path.isfile(fpath) and fname.lower().endswith(
                (".jpg", ".jpeg", ".png", ".gif", ".webp")
            ):
                encoded = _encode_image_to_base64(fpath)
                if encoded:
                    images.append({"filename": fname, "data": encoded})

    for fname in sorted(os.listdir(listing_dir)):
        fpath = os.path.join(listing_dir, fname)
        if (
            os.path.isfile(fpath)
            and ("floor_plan" in fname.lower() or "floorplan" in fname.lower())
            and fname.lower().endswith((".jpg", ".jpeg", ".png", ".gif", ".webp"))
        ):
            encoded = _encode_image_to_base64(fpath)
            if encoded:
                floor_plans.append({"filename": fname, "data": encoded})

    return {"images": images, "floor_plans": floor_plans}


def _build_response_listing(listing: dict, rank: int, media_base: str) -> dict:
    """Build a frontend-friendly JSON object for a single listing."""
    title = (listing.get("title") or "").strip()
    price_text = (listing.get("price_text") or "").strip()

    postcode_match = scraper.UK_POSTCODE_RE.search(title)
    postcode = postcode_match.group(0).strip() if postcode_match else None

    total = listing.get("planning_total_decided", 0)
    accepted = listing.get("planning_accepted_count", 0)
    pct = listing.get("planning_acceptance_pct")

    listing_dir = os.path.join(media_base, str(rank))
    media = _collect_media_for_listing(listing_dir)

    return {
        "rank": rank,
        "address": title or None,
        "postcode": postcode,
        "price": price_text or None,
        "plusFees": "plus fees" in price_text.lower(),
        "url": listing.get("url"),
        "planningRating": {
            "percentage": round(pct, 1) if pct is not None else None,
            "ratio": f"{accepted}/{total}" if total > 0 else None,
            "accepted": accepted,
            "total": total,
            "error": listing.get("planning_error"),
        },
        "images": media["images"],
        "floorPlans": media["floor_plans"],
        "imageCount": listing.get("no_of_images", len(media["images"])),
    }


@app.route("/api/search", methods=["POST"])
def api_search():
    """
    Search for auction properties, evaluate planning permissions, scrape media,
    and return the top 3 ranked by planning acceptance rate.

    Request body:
      {
        "location": "London",
        "minPrice": 50000,
        "maxPrice": 200000
      }
    """
    body = request.get_json(force=True, silent=True) or {}
    location = (body.get("location") or "").strip()
    min_price = body.get("minPrice")
    max_price = body.get("maxPrice")

    if not location:
        return jsonify({"error": "Location is required"}), 400

    if min_price is not None:
        try:
            min_price = int(min_price)
        except (ValueError, TypeError):
            min_price = None

    if max_price is not None:
        try:
            max_price = int(max_price)
        except (ValueError, TypeError):
            max_price = None

    try:
        print(f"\n[API] Searching: location={location}, min={min_price}, max={max_price}")

        listings = scraper.run(location, min_price, max_price, buyable_only=True)
        print(f"[API] Found {len(listings)} listing(s)")

        if not listings:
            return jsonify({
                "count": 0,
                "listings": [],
                "message": "No listings found for this search. Try a broader location or price range.",
            })

        scrapable = [
            lst for lst in listings
            if "auctionhouse.co.uk" in (lst.get("url") or "").lower()
            and ("/lot/" in (lst.get("url") or "").lower() or "/property/" in (lst.get("url") or "").lower())
        ]
        to_process = scrapable[:TOP_N] if scrapable else listings[:TOP_N]

        print(f"[API] Evaluating planning permissions...")
        to_process = scraper.evaluate_planning_for_listings(to_process)

        to_process.sort(
            key=lambda x: (x.get("planning_acceptance_pct") or -1),
            reverse=True,
        )

        top = to_process[:TOP_N]

        print(f"[API] Scraping images for {len(top)} listing(s)...")
        scraper.scrape_and_save_top_listings_media(top, len(top))

        media_base = os.path.join(MEDIA_DIR, f"top_{len(top)}")

        response_listings = []
        for i, lst in enumerate(top, 1):
            response_listings.append(_build_response_listing(lst, i, media_base))

        scraper._write_top3_json(top)

        print(f"[API] Returning {len(response_listings)} result(s)")
        return jsonify({
            "count": len(response_listings),
            "totalFound": len(listings),
            "listings": response_listings,
        })

    except Exception as e:
        print(f"[API] Error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/api/media/<path:filepath>")
def serve_media(filepath):
    """Serve scraped media files."""
    return send_from_directory(MEDIA_DIR, filepath)


@app.route("/api/top3")
def api_top3():
    """Serve the last saved top3.json results with cached images from disk."""
    top3_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "top3.json")
    if not os.path.isfile(top3_path):
        return jsonify({"count": 0, "listings": [], "message": "No previous results. Run a search first."})
    try:
        with open(top3_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        count = data.get("count", len(data.get("listings", [])))
        media_base = os.path.join(MEDIA_DIR, f"top_{count}")

        for i, lst in enumerate(data.get("listings", []), 1):
            media = _collect_media_for_listing(os.path.join(media_base, str(i)))
            lst["images"] = media["images"]
            lst["floor_plans"] = media["floor_plans"]

        return jsonify(data)
    except Exception as e:
        return jsonify({"count": 0, "listings": [], "error": str(e)})


@app.route("/api/area-prices")
def api_area_prices():
    """
    Return average/median house prices for the area around a postcode.
    Query params: postcode (e.g. "E15 1HR")
    Strategy: try exact postcode, then sector (E15 1), then district (E15).
    """
    postcode = (request.args.get("postcode") or "").strip().upper()
    if not postcode:
        return jsonify({"error": "postcode query parameter is required"}), 400

    if not os.path.isfile(CSV_PATH):
        return jsonify({"error": "landPropertyData.csv not found"}), 500

    index = _load_price_index()

    parts = postcode.split()
    district = parts[0] if parts else postcode
    sector = (district + " " + parts[1][0]) if len(parts) >= 2 and len(parts[1]) > 0 else district

    levels = [
        ("postcode", postcode),
        ("sector", sector),
        ("district", district),
    ]

    for level_name, key in levels:
        entries = index.get(key)
        if entries and len(entries) >= 3:
            stats = _compute_price_stats(entries)
            stats["level"] = level_name
            stats["area"] = key
            return jsonify(stats)

    return jsonify({
        "count": 0,
        "area": postcode,
        "level": "none",
        "message": "No price data found for this area",
    })


@app.route("/api/rent-stats")
def api_rent_stats():
    """
    Return average monthly rent data for the local authority area around a postcode.
    Uses postcodes.io (free) to map postcode -> local authority name, then looks up
    the ONS Private Rental Market Statistics.
    Query params: postcode (e.g. "E15 1HR")
    """
    postcode = (request.args.get("postcode") or "").strip().upper()
    if not postcode:
        return jsonify({"error": "postcode query parameter is required"}), 400

    import urllib.request
    import urllib.parse

    encoded = urllib.parse.quote(postcode.replace(" ", ""))
    try:
        req = urllib.request.Request(
            f"https://api.postcodes.io/postcodes/{encoded}",
            headers={"User-Agent": "LotLens/1.0"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            pdata = json.loads(resp.read().decode())
    except Exception as e:
        return jsonify({"error": f"Postcode lookup failed: {e}"}), 502

    if pdata.get("status") != 200 or not pdata.get("result"):
        return jsonify({"error": f"Postcode not found: {postcode}"}), 404

    result = pdata["result"]
    la_name = result.get("admin_district") or ""
    region = result.get("region") or ""

    rent_index = _load_rent_index()

    area_data = None
    matched_area = None
    for candidate in [la_name, region]:
        if not candidate:
            continue
        key = candidate.upper()
        if key in rent_index:
            area_data = rent_index[key]
            matched_area = candidate
            break
        for suffix in [" UA", " London Boro", " City of"]:
            if (key + suffix) in rent_index:
                area_data = rent_index[key + suffix]
                matched_area = candidate
                break
            if key.endswith(suffix.upper()) and key.replace(suffix.upper(), "").strip() in rent_index:
                area_data = rent_index[key.replace(suffix.upper(), "").strip()]
                matched_area = candidate
                break
        if area_data:
            break

    if not area_data:
        for idx_key, idx_val in rent_index.items():
            if isinstance(idx_val, dict) and la_name.upper() in idx_key:
                area_data = idx_val
                matched_area = la_name
                break

    if not area_data:
        return jsonify({
            "area": la_name or postcode,
            "region": region,
            "message": "No rent data found for this area",
            "byBedroom": [],
        })

    bedroom_types = ["Room", "Studio", "One Bedroom", "Two Bedrooms", "Three Bedrooms", "Four+ Bedrooms"]
    by_bedroom = []
    for bt in bedroom_types:
        entry = area_data.get(bt)
        if entry:
            by_bedroom.append({
                "type": bt,
                "count": entry.get("count"),
                "mean": entry.get("mean"),
                "lowerQuartile": entry.get("lower_quartile"),
                "median": entry.get("median"),
                "upperQuartile": entry.get("upper_quartile"),
            })

    overall = area_data.get("All", {})

    return jsonify({
        "area": matched_area or la_name,
        "region": region,
        "mean": overall.get("mean"),
        "median": overall.get("median"),
        "lowerQuartile": overall.get("lower_quartile"),
        "upperQuartile": overall.get("upper_quartile"),
        "count": overall.get("count"),
        "byBedroom": by_bedroom,
    })


def _load_openai_key() -> str:
    secrets_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ibex_secrets.json")
    with open(secrets_path, "r") as f:
        data = json.load(f)
    key = data.get("OPEN_AI_API_KEY")
    if not key:
        raise ValueError("OPEN_AI_API_KEY not found in ibex_secrets.json")
    return key


_PLANNING_SYSTEM_PROMPT = (
    "You are an expert UK planning permission analyst. "
    "You will receive a numbered list of planning application descriptions from a local council area.\n\n"
    "Your task: categorise EVERY single application into EXACTLY ONE of the categories below. "
    "There is NO 'Other' category. You MUST pick the closest match from this list. "
    "If an application spans multiple categories (e.g. rear extension with loft conversion), "
    "pick the MAIN or largest scope of work.\n\n"
    "ALLOWED CATEGORIES (use these names EXACTLY — all are specific, actionable planning types):\n"
    "1. Rear Extension\n"
    "2. Side Extension\n"
    "3. Front Extension / Porch\n"
    "4. Loft Conversion\n"
    "5. Garage Conversion\n"
    "6. Garage / Carport Build\n"
    "7. Kitchen Renovation\n"
    "8. Bathroom Renovation\n"
    "9. Internal Alterations\n"
    "10. Roof Alterations\n"
    "11. Conservatory / Orangery\n"
    "12. Outbuilding / Garden Room\n"
    "13. Dropped Kerb / Driveway\n"
    "14. Boundary Wall / Fencing\n"
    "15. Tree Works\n"
    "16. Solar Panels / Renewables\n"
    "17. Window / Door Replacement\n"
    "18. Demolition\n"
    "19. New Build Dwelling\n"
    "20. Subdivision / Flats Conversion\n"
    "21. Change of Use\n"
    "22. Listed Building Consent\n\n"
    "DECISION STATUS: For each application, determine from the text whether it was:\n"
    "- 'approved' — if description/decision contains words like approved, granted, permitted, permission granted\n"
    "- 'not_approved' — if it contains refused, rejected, withdrawn, dismissed\n"
    "- 'unknown' — if no decision is mentioned or it says pending/undecided\n\n"
    "Return valid JSON with this exact structure:\n"
    '{"categories": [{"id": 1, "category": "<exact category name from list>", "status": "approved|not_approved|unknown"}, ...]}\n\n'
    "RULES:\n"
    "- You MUST return one entry per input application (same count as input).\n"
    "- The 'id' field must match the input line number.\n"
    "- Use ONLY the 22 category names listed above, spelled exactly.\n"
    "- Do NOT use 'Other', 'Unknown', or any category not in the list. Pick the closest match."
)

_AI_BATCH_SIZE = 150


def _categorise_batch(client, batch: list[str]) -> list[dict]:
    """Send a single batch of descriptions to OpenAI and return categorised results."""
    numbered = "\n".join(f"{i+1}. {d}" for i, d in enumerate(batch))
    max_tokens = max(4000, len(batch) * 30)

    response = client.chat.completions.create(
        model="gpt-5.2",
        temperature=0,
        max_completion_tokens=max_tokens,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": _PLANNING_SYSTEM_PROMPT},
            {"role": "user", "content": numbered},
        ],
    )

    raw = response.choices[0].message.content or "{}"
    parsed = json.loads(raw)
    return parsed.get("categories", [])


def _categorise_applications_with_ai(descriptions: list[str]) -> list[dict]:
    """Use OpenAI to categorise planning application descriptions into common types.

    Processes all applications by splitting into batches and running them
    concurrently so there is no limit on the number analysed.
    """
    from concurrent.futures import ThreadPoolExecutor, as_completed

    client = OpenAI(api_key=_load_openai_key())

    if len(descriptions) <= _AI_BATCH_SIZE:
        return _categorise_batch(client, descriptions)

    batches = [
        descriptions[i : i + _AI_BATCH_SIZE]
        for i in range(0, len(descriptions), _AI_BATCH_SIZE)
    ]

    all_results: list[dict] = []
    with ThreadPoolExecutor(max_workers=min(len(batches), 5)) as pool:
        futures = {
            pool.submit(_categorise_batch, client, batch): idx
            for idx, batch in enumerate(batches)
        }
        batch_results: dict[int, list[dict]] = {}
        for future in as_completed(futures):
            batch_idx = futures[future]
            batch_results[batch_idx] = future.result()

    for idx in sorted(batch_results):
        all_results.extend(batch_results[idx])

    return all_results


@app.route("/api/planning-breakdown", methods=["POST"])
def api_planning_breakdown():
    """
    Fetch all planning applications near a postcode from the Ibex API,
    then use OpenAI to categorise them into common types. Returns category
    counts with approval/rejection breakdown suitable for a bar chart.

    Request body: {"postcode": "E15 1HR"}
    """
    body = request.get_json(force=True, silent=True) or {}
    postcode = (body.get("postcode") or "").strip()

    if not postcode:
        return jsonify({"error": "postcode is required"}), 400

    try:
        from geopy.geocoders import Nominatim
        geolocator = Nominatim(user_agent="lotlens_planning_breakdown")
        loc = geolocator.geocode(postcode + ", UK", timeout=10)
        if not loc:
            return jsonify({"error": f"Could not geocode postcode: {postcode}"}), 400
        lat, lon = loc.latitude, loc.longitude
    except Exception as e:
        return jsonify({"error": f"Geocoding failed: {e}"}), 500

    try:
        import test as ibex_client
        apps: list = []
        page = 1
        while True:
            batch = ibex_client.search(
                latitude=lat,
                longitude=lon,
                radius_m=500,
                page_size=500,
                page=page,
                extensions=["heading", "project_type"],
            )
            if not isinstance(batch, list) or len(batch) == 0:
                break
            apps.extend(batch)
            if len(batch) < 500:
                break
            page += 1
    except Exception as e:
        return jsonify({"error": f"Ibex API error: {e}"}), 502

    if len(apps) == 0:
        return jsonify({
            "postcode": postcode,
            "totalApplications": 0,
            "categories": [],
            "message": "No planning applications found in this area.",
        })

    descriptions = []
    for app in apps:
        heading = app.get("heading") or app.get("description") or app.get("proposal") or ""
        decision = (app.get("normalised_decision") or app.get("raw_decision") or "").strip()
        desc = heading.strip()
        if decision:
            desc += f" [Decision: {decision}]"
        descriptions.append(desc)

    try:
        ai_results = _categorise_applications_with_ai(descriptions)
    except Exception as e:
        print(f"[PLANNING-BREAKDOWN] OpenAI error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"AI categorisation failed: {e}"}), 500

    category_stats: dict[str, dict] = {}
    for item in ai_results:
        cat = (item.get("category") or "").strip()
        if not cat or cat not in PLANNING_BREAKDOWN_ALLOWED_CATEGORIES:
            continue
        status = item.get("status", "unknown")
        if cat not in category_stats:
            category_stats[cat] = {"approved": 0, "not_approved": 0, "unknown": 0, "total": 0}
        category_stats[cat]["total"] += 1
        if status == "approved":
            category_stats[cat]["approved"] += 1
        elif status == "not_approved":
            category_stats[cat]["not_approved"] += 1
        else:
            category_stats[cat]["unknown"] += 1

    categories = sorted(
        [
            {
                "name": name,
                "total": stats["total"],
                "approved": stats["approved"],
                "notApproved": stats["not_approved"],
                "unknown": stats["unknown"],
                "approvalRate": round(100 * stats["approved"] / stats["total"], 1) if stats["total"] > 0 else 0,
            }
            for name, stats in category_stats.items()
        ],
        key=lambda x: x["total"],
        reverse=True,
    )

    total_apps = sum(c["total"] for c in categories)
    total_approved = sum(c["approved"] for c in categories)

    return jsonify({
        "postcode": postcode,
        "totalApplications": total_apps,
        "totalApproved": total_approved,
        "overallApprovalRate": round(100 * total_approved / total_apps, 1) if total_apps > 0 else 0,
        "categories": categories,
    })


@app.route("/api/suggest-rooms", methods=["POST"])
def api_suggest_rooms():
    """
    Accept existing walls+labels, the floor plan image, and the number of
    extra bedrooms / bathrooms.  Returns updated walls+labels with new
    partition walls inserted to subdivide existing rooms.
    """
    body = request.get_json(force=True, silent=True) or {}
    image_data = (body.get("image") or "").strip()
    extra_bedrooms = int(body.get("extraBedrooms") or 0)
    extra_baths = int(body.get("extraBaths") or 0)
    existing_walls = body.get("existingWalls") or []
    existing_labels = body.get("existingLabels") or []
    total_w = float(body.get("totalWidth") or 0)
    total_h = float(body.get("totalHeight") or 0)

    if not image_data:
        return jsonify({"error": "image is required"}), 400
    if not existing_walls:
        return jsonify({"error": "existingWalls is required"}), 400

    BEDROOM_MIN_AREA = 6.5    # m²
    BATHROOM_MIN_AREA = 4.5   # m² — realistic usable bathroom (was 3.5)
    REMAINING_MIN_AREA = 4.0   # leftover room must still be usable

    total_footprint = total_w * total_h if (total_w and total_h) else 80.0

    max_bedrooms = 0
    avail = total_footprint
    while avail >= BEDROOM_MIN_AREA + REMAINING_MIN_AREA:
        avail -= BEDROOM_MIN_AREA
        max_bedrooms += 1

    max_baths = 0
    avail2 = total_footprint
    while avail2 >= BATHROOM_MIN_AREA + REMAINING_MIN_AREA:
        avail2 -= BATHROOM_MIN_AREA
        max_baths += 1

    if extra_bedrooms + extra_baths == 0:
        return jsonify({
            "walls": existing_walls,
            "labels": existing_labels,
            "totalWidth": total_w,
            "totalHeight": total_h,
            "maxBedrooms": max_bedrooms,
            "maxBaths": max_baths,
        })

    needed_area = (extra_bedrooms * BEDROOM_MIN_AREA) + (extra_baths * BATHROOM_MIN_AREA)
    if needed_area + REMAINING_MIN_AREA > total_footprint:
        problems = []
        if extra_bedrooms > 0:
            problems.append(f"{extra_bedrooms} bedroom{'s' if extra_bedrooms > 1 else ''} (each ≥ {BEDROOM_MIN_AREA} m²)")
        if extra_baths > 0:
            problems.append(f"{extra_baths} bathroom{'s' if extra_baths > 1 else ''} (each ≥ {BATHROOM_MIN_AREA} m²)")
        return jsonify({
            "walls": existing_walls,
            "labels": existing_labels,
            "totalWidth": total_w,
            "totalHeight": total_h,
            "maxBedrooms": max_bedrooms,
            "maxBaths": max_baths,
            "feasible": False,
            "message": (
                f"Not enough space to add {' and '.join(problems)}. "
                f"Total floor area is ~{round(total_footprint, 1)} m² — need at least "
                f"{round(needed_area + REMAINING_MIN_AREA, 1)} m² to keep remaining rooms usable."
            ),
        })

    walls_text = "EXISTING WALL SEGMENTS (metres, floor 0=ground, 1=first):\n"
    for idx, w in enumerate(existing_walls):
        fl = w.get("floor", 0)
        walls_text += (
            f"  {idx + 1}. ({w.get('x1',0)},{w.get('y1',0)}) -> "
            f"({w.get('x2',0)},{w.get('y2',0)})  floor={fl}\n"
        )

    labels_text = "EXISTING ROOM LABELS:\n"
    for idx, lb in enumerate(existing_labels):
        fl = lb.get("floor", 0)
        labels_text += (
            f"  {idx + 1}. \"{lb.get('label','Room')}\" at "
            f"({lb.get('cx',0)},{lb.get('cy',0)})  floor={fl}\n"
        )

    room_requests = []
    for i in range(extra_bedrooms):
        room_requests.append(f"Bedroom (extra {i + 1})")
    for i in range(extra_baths):
        room_requests.append(f"Bathroom (extra {i + 1})")
    rooms_description = ", ".join(room_requests)

    client = OpenAI(api_key=_load_openai_key())

    prompt = (
        "You are an expert UK architect modifying a floor plan.\n\n"
        f"Overall floor plan dimensions: {total_w}m x {total_h}m\n\n"
        f"{walls_text}\n"
        f"{labels_text}\n"
        f"TASK: Add partition walls to subdivide the largest rooms and create: "
        f"{rooms_description}.\n\n"

        "MINIMUM DIMENSIONS FOR NEW ROOMS ONLY:\n"
        "These constraints apply to the NEW room being created, NOT to the "
        "remaining portion of the subdivided room:\n\n"
        "  BEDROOM: min area 6.5 m², min width 2.15 m on the shorter side, "
        "aim for roughly 3m x 2.5m or larger\n"
        "  BATHROOM / EN-SUITE / WC: min area 4.5 m², min width 1.8 m on the "
        "shorter side, aim for roughly 2.2m x 2.2m or larger — a person must "
        "be able to fit a toilet, sink, and shower/bath comfortably\n\n"

        "REMAINING ROOM CONSTRAINTS (very relaxed):\n"
        "The leftover portion of the subdivided room has NO aspect ratio limit. "
        "It can be L-shaped, rectangular, or any shape. The only hard rule is:\n"
        "  - No passage or gap narrower than 0.2 m (anything ≥ 0.2 m wide is fine)\n"
        "  - The remaining room should still have at least 3 m² of usable area\n"
        "Do NOT refuse a subdivision just because the remaining room is L-shaped "
        "or has an unusual aspect ratio — that is perfectly acceptable.\n\n"

        "HOW TO SUBDIVIDE — TWO METHODS:\n"
        "Use whichever method produces the best new room shape:\n\n"
        "  METHOD A — SINGLE WALL (bisect):\n"
        "    One horizontal or vertical wall across the room, dividing it in two.\n\n"
        "  METHOD B — CORNER POCKET (preferred for bathrooms):\n"
        "    TWO walls meeting at a right angle in a corner, carving out a "
        "rectangular pocket. The remaining room becomes L-shaped — this is fine.\n"
        "    Example: carve a 1.9m × 1.9m bathroom from the top-left corner of "
        "a 5m × 4m room by adding a vertical wall and a horizontal wall.\n\n"

        "ROOMS THAT MUST NEVER BE SUBDIVIDED (for ANY reason):\n"
        "- NEVER subdivide a Bathroom, En-suite, WC, or Shower Room — not to "
        "create a bedroom, not to create another bathroom, not for anything. "
        "Bathrooms are always left intact.\n"
        "- NEVER subdivide a room that is already smaller than 5 m².\n"
        "- NEVER subdivide a Hallway, Landing, or Stairs area.\n\n"

        "SUBDIVISION STRATEGY — BIGGEST ELIGIBLE ROOM FIRST:\n"
        "Always subdivide the eligible room with the LARGEST floor area first. "
        "Eligible rooms are any room NOT in the 'never subdivide' list above. "
        "Prefer subdividing living rooms, reception rooms, dining rooms, or large "
        "bedrooms. Repeat for each additional room.\n\n"

        "FEASIBILITY:\n"
        "Only mark feasible=false if the new room literally cannot fit anywhere "
        "(every room is too small to carve out the minimum area). "
        "Do NOT refuse because of aspect ratios on remaining rooms or L-shapes — "
        "those are allowed. Be as permissive as possible.\n\n"

        "RULES:\n"
        "1. Keep ALL existing walls unchanged. Only ADD new wall segments.\n"
        "2. New walls must be horizontal or vertical.\n"
        "3. Always subdivide the BIGGEST ELIGIBLE room first (by area).\n"
        "4. NEVER subdivide an existing Bathroom, WC, En-suite, or Shower Room "
        "for ANY purpose — leave all bathrooms completely untouched.\n"
        "5. No gap or passage narrower than 0.2 m.\n"
        "6. New bathrooms must be at least 4.5 m² (≈ 2.2m × 2.1m) — large enough "
        "for a toilet, sink, and shower. Do NOT create tiny bathrooms.\n"
        "7. New bedrooms must be at least 6.5 m² (≈ 3m × 2.2m).\n"
        "8. Update the labels: the subdivided part keeps the original label, "
        "add a new label centred in the new room.\n"
        "9. Assign each new wall/label the same floor as the room being split.\n"
        "10. Do NOT extend the building footprint.\n"
        "11. Label new bedrooms as 'Bedroom N' (numbered sequentially).\n"
        "12. Label new bathrooms as 'Bathroom N' or 'En-suite'.\n\n"

        "Return valid JSON ONLY, no markdown:\n"
        '{"walls": [{"x1": <float>, "y1": <float>, "x2": <float>, "y2": <float>, '
        '"floor": 0 or 1}, ...],\n'
        ' "labels": [{"label": "Room Name", "cx": <float>, "cy": <float>, '
        '"floor": 0 or 1}, ...],\n'
        ' "totalWidth": <float>, "totalHeight": <float>,\n'
        ' "feasible": true or false,\n'
        ' "message": "<only if feasible is false — explain what cannot fit>"}\n\n'
        "If feasible is true: walls must include ALL walls (original + new), "
        "labels must include ALL labels (original + new/updated).\n"
        "If feasible is false: return original walls and labels unchanged.\n"
    )

    try:
        response = client.chat.completions.create(
            model="gpt-5.2",
            temperature=0.2,
            max_completion_tokens=8000,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": image_data, "detail": "high"},
                        },
                    ],
                },
            ],
        )

        raw = response.choices[0].message.content or "{}"
        parsed = json.loads(raw)

        ai_feasible = parsed.get("feasible", True)
        ai_message = parsed.get("message", "")

        if ai_feasible is False:
            return jsonify({
                "walls": existing_walls,
                "labels": existing_labels,
                "totalWidth": total_w,
                "totalHeight": total_h,
                "maxBedrooms": max_bedrooms,
                "maxBaths": max_baths,
                "feasible": False,
                "message": ai_message or (
                    "Cannot add the requested rooms while meeting minimum "
                    "size requirements (bedrooms ≥ 6.5 m², bathrooms ≥ 4.5 m²)."
                ),
            })

        ai_walls = parsed.get("walls", [])
        ai_labels = parsed.get("labels", [])
        new_total_w = parsed.get("totalWidth", total_w)
        new_total_h = parsed.get("totalHeight", total_h)

        validated_walls = []
        for w in ai_walls:
            x1 = float(w.get("x1", 0))
            y1 = float(w.get("y1", 0))
            x2 = float(w.get("x2", 0))
            y2 = float(w.get("y2", 0))
            fl = int(w.get("floor", 0))
            if fl not in (0, 1):
                fl = 0
            if not (x1 == x2 and y1 == y2):
                validated_walls.append({
                    "x1": round(x1, 2), "y1": round(y1, 2),
                    "x2": round(x2, 2), "y2": round(y2, 2),
                    "floor": fl,
                })

        validated_labels = []
        for lb in ai_labels:
            validated_labels.append({
                "label": lb.get("label", "Room"),
                "cx": round(float(lb.get("cx", 0)), 2),
                "cy": round(float(lb.get("cy", 0)), 2),
                "floor": int(lb.get("floor", 0)),
            })

        return jsonify({
            "walls": validated_walls,
            "labels": validated_labels,
            "totalWidth": round(float(new_total_w), 2),
            "totalHeight": round(float(new_total_h), 2),
            "maxBedrooms": max_bedrooms,
            "maxBaths": max_baths,
            "feasible": True,
        })

    except Exception as e:
        print(f"[SUGGEST-ROOMS] OpenAI error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"AI room suggestion failed: {e}"}), 500


@app.route("/api/analyze-floorplan", methods=["POST"])
def api_analyze_floorplan():
    """
    Send a floor plan image to OpenAI Vision and return wall segments
    (line endpoints in metres) plus room labels with centre coordinates.
    This is the "trace walls, then extrude" approach — like reading an
    architectural drawing and extruding walls in Blender.
    """
    body = request.get_json(force=True, silent=True) or {}
    image_data = (body.get("image") or "").strip()

    if not image_data:
        return jsonify({"error": "image is required"}), 400

    client = OpenAI(api_key=_load_openai_key())

    prompt = (
        "You are an expert architect who reads architectural floor plan drawings.\n\n"
        "TASK: Look at this floor plan image very carefully and:\n"
        "1. Trace every WALL as a line segment (start/end coordinates in metres).\n"
        "2. Provide the label and centre-point of every ROOM.\n\n"

        "=== STEP 1: READ PRINTED DIMENSIONS FIRST ===\n"
        "Before tracing any walls, look for printed dimensions on the plan "
        "(e.g. '2.70m x 2.16m' or '8'10\" x 7'1\"'). These are your ground "
        "truth — use them to calibrate ALL coordinates.\n"
        "If the plan says Kitchen is 2.70m x 2.16m, the kitchen walls MUST "
        "produce a rectangle of exactly those dimensions.\n"
        "Convert imperial to metric: 1 foot = 0.3048m, 1 inch = 0.0254m.\n\n"

        "=== STEP 2: WHAT IS NOT A WALL ===\n\n"
        "STAIRS — these are NOT walls:\n"
        "  (a) Closely-spaced parallel lines (treads/risers)\n"
        "  (b) An arrow labelled 'UP' or 'DN'\n"
        "  (c) A label like 'Stairs' or 'Staircase'\n"
        "  (d) A zigzag or dog-leg outline with step lines\n"
        "  (e) Winder stairs (triangular tapered lines)\n"
        "Do NOT trace any tread/step line as a wall. Only trace the real "
        "perimeter walls that form the stairwell shaft edges.\n\n"

        "DOORS — these are NOT walls:\n"
        "  (a) Quarter-circle arc with a line (door swing)\n"
        "  (b) A gap in the wall with a thin line across it\n"
        "  (c) Double arcs (French doors)\n"
        "  (d) Sliding-door symbol (parallel offset lines)\n"
        "Where a door exists: the wall STOPS on each side. Output two wall "
        "segments with a GAP between them. Do NOT run a wall through a door.\n\n"

        "WINDOWS — walls continue through these:\n"
        "Windows appear as double lines or thin parallel lines set into walls. "
        "The wall continues THROUGH windows — no gap needed.\n\n"

        "=== STEP 3: TRACE WALLS ===\n"
        "- Walls are the thick black/dark lines. Trace along the centre.\n"
        "- Each wall is ONE line segment from (x1,y1) to (x2,y2).\n"
        "- Shared walls between rooms: ONE segment, not two.\n"
        "- Trace both outer perimeter walls and interior partition walls.\n"
        "- Walls must be horizontal or vertical. Horizontal: y1==y2. "
        "Vertical: x1==x2.\n\n"

        "=== ROOM SHAPE RULES (CRITICAL) ===\n"
        "Every room must be a proper, usable rectangle or near-rectangle:\n"
        "- NO tiny slit rooms: every room must be at least 1.2m on its "
        "shortest side.\n"
        "- NO nooks or crannies: if a wall creates a sliver of space "
        "narrower than 0.3m, that wall is wrong — remove it.\n"
        "- Rooms should be roughly rectangular. If a room ends up as an "
        "extremely long narrow corridor (aspect ratio > 4:1), you have "
        "probably misread a wall.\n"
        "- Room labels must NOT overlap: each label should be at the "
        "centre of its own distinct room area.\n"
        "- The total number of rooms should match what is visible in the "
        "plan. Do not invent extra rooms.\n\n"

        "=== COORDINATE SYSTEM ===\n"
        "1. Top-left of each floor's footprint is (0, 0). X right, Y down.\n"
        "2. Use printed dimensions to set exact coordinates. If no "
        "dimensions, estimate from typical UK house sizes (6-10m wide, "
        "6-12m deep).\n\n"

        "=== ACCURACY CHECKS (do these before outputting) ===\n"
        "1. Does each room match its printed dimensions (if given)?\n"
        "2. Are there any walls running through doors? Remove them.\n"
        "3. Are there any walls tracing stair treads? Remove them.\n"
        "4. Does any room have a side shorter than 1.2m? If so, the wall "
        "is probably wrong.\n"
        "5. Are wall endpoints connected? Corners must share exact coords.\n"
        "6. Count your rooms — does it match the drawing?\n\n"

        "=== FLOORS ===\n"
        "- Multiple floors: floor=0 for ground, floor=1 for first/upper.\n"
        "- Each floor has its own (0,0) origin.\n"
        "- Single floor: use floor=0.\n\n"

        "=== ROOM LABELS ===\n"
        "- Label each room exactly as printed, or infer: 'Kitchen', "
        "'Bedroom 1', 'Bathroom', etc.\n"
        "- Add 'Stairs' label at staircase centres.\n"
        "- Centre-point (cx,cy) must be inside the room's walls.\n\n"

        "Return valid JSON ONLY, no markdown:\n"
        '{"walls": [\n'
        '  {"x1": <float>, "y1": <float>, "x2": <float>, "y2": <float>, '
        '"floor": 0 or 1}\n'
        '],\n'
        ' "labels": [\n'
        '  {"label": "Room Name", "cx": <float>, "cy": <float>, '
        '"floor": 0 or 1}\n'
        '],\n'
        ' "totalWidth": <float metres>, "totalHeight": <float metres>}\n'
    )

    try:
        response = client.chat.completions.create(
            model="gpt-5.2",
            temperature=0.1,
            max_completion_tokens=8000,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": image_data, "detail": "high"},
                        },
                    ],
                },
            ],
        )

        raw = response.choices[0].message.content or "{}"
        parsed = json.loads(raw)
        walls = parsed.get("walls", [])
        labels = parsed.get("labels", [])
        total_w = parsed.get("totalWidth", 0)
        total_h = parsed.get("totalHeight", 0)

        MIN_WALL_LENGTH = 0.25  # metres — anything shorter is noise

        validated_walls = []
        for w in walls:
            x1 = float(w.get("x1", 0))
            y1 = float(w.get("y1", 0))
            x2 = float(w.get("x2", 0))
            y2 = float(w.get("y2", 0))
            floor_idx = int(w.get("floor", 0))
            if floor_idx not in (0, 1):
                floor_idx = 0
            length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
            if length < MIN_WALL_LENGTH:
                continue
            validated_walls.append({
                "x1": round(x1, 2), "y1": round(y1, 2),
                "x2": round(x2, 2), "y2": round(y2, 2),
                "floor": floor_idx,
            })

        validated_labels = []
        for lb in labels:
            label = lb.get("label", "Room")
            cx = float(lb.get("cx", 0))
            cy = float(lb.get("cy", 0))
            floor_idx = int(lb.get("floor", 0))
            if floor_idx not in (0, 1):
                floor_idx = 0
            validated_labels.append({
                "label": label,
                "cx": round(cx, 2),
                "cy": round(cy, 2),
                "floor": floor_idx,
            })

        if not total_w and validated_walls:
            total_w = max(max(w["x1"], w["x2"]) for w in validated_walls)
        if not total_h and validated_walls:
            total_h = max(max(w["y1"], w["y2"]) for w in validated_walls)

        return jsonify({
            "walls": validated_walls,
            "labels": validated_labels,
            "totalWidth": round(float(total_w), 2),
            "totalHeight": round(float(total_h), 2),
        })

    except Exception as e:
        print(f"[ANALYZE-FLOORPLAN] OpenAI error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Floor plan analysis failed: {e}"}), 500


@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/ibex-test", methods=["GET"])
def api_ibex_test():
    """
    Test the Ibex API endpoint (https://ibex.seractech.co.uk/applications).
    Performs a minimal radius search and returns success/failure.
    """
    try:
        import test as ibex_client
        # Small radius search near London
        results = ibex_client.search(
            latitude=51.5074,
            longitude=-0.1278,
            radius_m=200,
            page_size=5,
            page=1,
        )
        return jsonify({
            "ok": True,
            "endpoint": ibex_client.SEARCH_ENDPOINT,
            "count": len(results),
            "message": "Ibex API responded successfully.",
        })
    except Exception as e:
        endpoint = "https://ibex.seractech.co.uk/search"
        try:
            import test as _ibex
            endpoint = _ibex.SEARCH_ENDPOINT
        except Exception:
            pass
        return jsonify({
            "ok": False,
            "endpoint": endpoint,
            "error": str(e),
        }), 503


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))
    print(f"Starting backend on port {port}...")
    app.run(host="0.0.0.0", port=port, debug=True)
