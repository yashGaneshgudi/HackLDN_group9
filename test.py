"""
Ibex API client for UK planning permission data.
Provides a `search()` function for radius-based planning application queries.
"""

import json
import os
from datetime import datetime, timedelta

import requests

_SECRETS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ibex_secrets.json")

BASE_URL = os.environ.get("IBEX_API_URL", "https://ibex.seractech.co.uk")
SEARCH_ENDPOINT = f"{BASE_URL}/search"


def _load_api_key() -> str:
    with open(_SECRETS_PATH, "r") as f:
        data = json.load(f)
    key = data.get("API_KEY")
    if not key:
        raise ValueError("API_KEY not found in ibex_secrets.json")
    return key


def search(
    latitude: float,
    longitude: float,
    radius_m: int = 500,
    page_size: int = 500,
    page: int = 1,
    filters: dict | None = None,
    extensions: list | None = None,
) -> list:
    """
    Search for planning applications within a radius of a lat/lon point.

    Returns a list of planning application dicts, each containing at minimum:
      - normalised_decision (or raw_decision)
      - normalised_application_type
      - address / description fields
    """
    api_key = _load_api_key()

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    payload = {
        "centre_point": {
            "latitude": latitude,
            "longitude": longitude,
        },
        "radius": radius_m,
        "page_size": page_size,
        "page": page,
    }

    if extensions:
        payload["extensions"] = extensions
    else:
        payload["extensions"] = [
            "centre_point",
            "heading",
            "project_type",
            "num_new_houses",
        ]

    if filters:
        payload["filters"] = filters

    if "seractech.co.uk" in BASE_URL:
        date_to = datetime.utcnow()
        date_from = date_to - timedelta(days=365 * 10)
        body = {
            "input": {
                "coordinates": [longitude, latitude],
                "srid": 4326,
                "radius": radius_m,
                "date_from": date_from.strftime("%Y-%m-%d"),
                "date_to": date_to.strftime("%Y-%m-%d"),
                "page": page,
                "page_size": min(page_size, 500),
            },
        }
    else:
        body = payload

    try:
        resp = requests.post(
            SEARCH_ENDPOINT,
            headers=headers,
            json=body,
            timeout=30,
        )
        resp.raise_for_status()
        data = resp.json()
    except requests.exceptions.ConnectionError as e:
        msg = str(e)
        if "NameResolutionError" in msg or "nodename nor servname" in msg or "Name or service not known" in msg:
            raise RuntimeError(
                f"DNS lookup failed for {BASE_URL} — the Ibex API domain does not resolve. "
                f"Set IBEX_API_URL env var to the correct endpoint, or contact Ibex support."
            )
        raise RuntimeError(f"Cannot connect to Ibex API at {BASE_URL}: {e}")
    except requests.exceptions.HTTPError as e:
        print(f"Ibex API HTTP error: {e}")
        if hasattr(e, "response") and e.response is not None:
            print(f"Response body: {e.response.text[:500]}")
        raise RuntimeError(f"Ibex API returned HTTP {e.response.status_code}")
    except requests.exceptions.RequestException as e:
        raise RuntimeError(f"Ibex API request failed: {e}")

    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        return data.get("results", data.get("applications", data.get("data", [])))
    return []
