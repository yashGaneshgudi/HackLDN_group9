# LotLens — Bid smarter, renovate with confidence

Search auction properties by location and price range, ranked by planning permission approval rates from the Ibex API, with scraped images and floor plans.

## How to Run

You need **two servers** running: the Python backend (Flask) and the frontend (Vite).

### Prerequisites

- Python 3.10+
- Node.js 18+
- `ibex_secrets.json` in the project root with your Ibex API key

### Quick Start (one command)

```sh
./start.sh
```

This starts both servers. Open **http://localhost:8080/search** in your browser.

### Manual Start (two terminals)

**Terminal 1 — Flask backend (port 5000):**

```sh
pip install -r requirements.txt
python3 backend.py
```

**Terminal 2 — Vite frontend (port 8080):**

```sh
npm install
npm run dev
```

Then open **http://localhost:8080/search** in your browser.

## How It Works

1. **Enter a location** (borough, town, postcode district) and optional price range
2. The backend scrapes **auctionhouse.co.uk** for matching listings
3. Each property is **geocoded** and checked against the **Ibex planning API** (500m radius)
4. Properties are **ranked** by planning permission approval rate (accepted / decided)
5. **Images and floor plans** are scraped from each listing's detail page
6. The **top 3** are displayed with image galleries, floor plans, and planning ratings

## Project Structure

```
backend.py                  — Flask API server
test.py                     — Ibex planning API client
auctionhouse_scraper.py     — Auction house scraper + planning evaluation
ibex_secrets.json           — Ibex API key (not committed)
requirements.txt            — Python dependencies
start.sh                    — Quick-start script

src/
  pages/LocationSearch.tsx  — Search form page
  components/LocationResults.tsx — Top 3 results display
  services/api.ts           — Frontend API client
  App.tsx                   — Routes
  components/layout/Navbar  — Navigation
```

## API Endpoint

**POST /api/search**

```json
{
  "location": "Hackney",
  "minPrice": 50000,
  "maxPrice": 300000
}
```

Returns the top 3 listings with planning data, images (base64), and floor plans.

## Tech Stack

- **Backend:** Python, Flask, BeautifulSoup, geopy, Ibex API
- **Frontend:** React, TypeScript, Vite, shadcn/ui, Tailwind CSS
