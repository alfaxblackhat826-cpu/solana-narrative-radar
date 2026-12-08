# Solana Narrative Radar

**Which Solana narratives are heating up — and which are cooling?**

Solana Narrative Radar is a narrative rotation tracker, onchain pool pulse, and daily recap generator for Solana market storytellers. It turns CoinGecko market data into an insight-first dashboard: sector rotation benchmarked against the Solana Ecosystem, Solana movers with sparklines, live Solana DEX pool activity, a one-click shareable daily recap (PNG card + X thread + Markdown), and a read-only Wallet Lens that maps any Solana wallet's holdings to today's narrative rotation.

Built by **AlfaX TecH** for the Long Tail hackathon (Superteam × CoinGecko API), Analytics, Data & Media track. Built during the hackathon window (1–15 Dec 2026).

**Live demo:** https://alfax-narrative-radar.surge.sh (mirror: https://solana-narrative-radar-alfax.surge.sh) — opens with a labeled build-time snapshot; add a CoinGecko Analyst key via the in-app "API Key" button for live data.

> Screenshots: see the [live demo](https://alfax-narrative-radar.surge.sh) — Narrative Rotation Board, Movers & Onchain Pulse, Daily Recap Generator, and Wallet Lens & Methodology.

## Features

- **Narrative Rotation Board** — 12 narratives (Solana Ecosystem benchmark, Solana Meme Coins, AI Agents, AI, DePIN, DeFi, Liquid Staking, Gaming, RWA, Payments, Oracle, Infrastructure) with market cap, 24h change, volume, share of total market cap, **Rotation Δ** vs the Solana benchmark, and a documented Momentum Score. Includes a rotation chart and an auto-written Rotation Note.
- **Solana Movers** — top 24h gainers/losers inside the Solana Ecosystem (top 100 by market cap, stablecoins excluded) with 7-day sparklines, plus trending searches.
- **Onchain Pulse** — Solana trending and new DEX pools with price, 24h change, liquidity, volume, volume/liquidity ratio and pool age; "fresh & liquid" filter for new pools with ≥$10k liquidity.
- **Daily Recap Generator** — auto-written headline and bullets, a downloadable 1200×675 PNG recap card, a copyable 5-post X thread, and Markdown export. Every number traces to the live data above it.
- **Wallet Lens** — connect Phantom or paste any Solana address to see SOL balance, priced token holdings, narrative exposure breakdown, and rotation alignment vs today's hottest narrative. Read-only; nothing is signed.
- **Graceful data handling** — 5-minute response caching, clear Live/Snapshot status pill, and a labeled build-time snapshot fallback so the demo never renders empty.

More views — Movers & Onchain Pulse, Daily Recap Generator, Wallet Lens & Methodology — are live in the [demo](https://alfax-narrative-radar.surge.sh).

## Quick start

No build step. Any static file server works:

```bash
git clone <your-fork-url>
cd solana-narrative-radar
python3 -m http.server 8000
# open http://localhost:8000
```

Or with Node:

```bash
npx serve .
```

Opening `index.html` directly from disk also works in most browsers, but a local server is recommended so fetch caching behaves consistently.

## Configuration

Copy `.env.example` to `.env` for reference. Because this is a static site, the API key is entered at runtime instead of being baked into code:

1. Open the app and click **API Key** (top right).
2. Paste your CoinGecko Analyst/Pro API key and save. Calls then go to `pro-api.coingecko.com` with the `x-cg-pro-api-key` header.
3. Without a key, the app uses the public CoinGecko API and the GeckoTerminal public API with caching and snapshot fallback.

The key is stored only in your browser's `localStorage` and is sent only to CoinGecko. **Never commit a real key.** For a production deployment with many users, put the key behind a small proxy (e.g. a serverless function) instead of shipping it to browsers.

| Variable | Purpose |
|---|---|
| `COINGECKO_API_KEY` | Your CoinGecko Analyst/Pro key (runtime-entered in this static build; proxy-injected in production) |
| `COINGECKO_API_BASE` | `https://pro-api.coingecko.com/api/v3` with a key, `https://api.coingecko.com/api/v3` without |
| `SOLANA_RPC_URL` | Solana JSON-RPC endpoint for Wallet Lens (default `https://api.mainnet-beta.solana.com`) |

## How CoinGecko API is used

CoinGecko data is the product — every section is powered by a listed endpoint, and each section header in the UI names its endpoint:

| Section | Endpoint |
|---|---|
| Market strip | `GET /global`, Solana price from `GET /coins/markets` |
| Narrative Rotation Board | `GET /coins/categories` (category market caps, 24h change, volume) |
| Solana Movers | `GET /coins/markets?category=solana-ecosystem&sparkline=true&price_change_percentage=24h,7d` |
| Trending Searches | `GET /search/trending` |
| Onchain Pulse | `GET /onchain/networks/solana/trending_pools`, `GET /onchain/networks/solana/new_pools` (GeckoTerminal public API equivalents when no key is set) |
| Wallet Lens pricing | `GET /onchain/networks/solana/tokens/multi/{addresses}`; with an Analyst key, `GET /onchain/wallets/{address}/balances?networks=solana` (top-50 holdings by value) |

Two implementation notes:

- CoinGecko's categories endpoint returns null market data for ecosystem categories (including `solana-ecosystem`), so the Solana Ecosystem benchmark is computed from the top-100 Solana Ecosystem markets: summed market cap and volume, market-cap-weighted 24h change.
- The **Momentum Score** and **Rotation Δ** are computed by this app from CoinGecko data; they are not CoinGecko fields. The formula is documented in the app's Methodology section: `Score = 50 + clamp(24h% × 3, −25, +25) + clamp(Vol/Mcap% × 1.5, 0, 15) + clamp(Rotation Δ × 2, −10, +10)`, clamped to 0–100.

Attribution follows the CoinGecko attribution guide: "Data provided by CoinGecko" and "On-chain data provided by GeckoTerminal" appear next to the data they describe and in the footer, with links.

## How Solana is used

- **Solana onchain data**: trending and new Solana DEX pools (Raydium, PumpSwap, Orca, Meteora, …) via CoinGecko onchain endpoints / GeckoTerminal, with pool liquidity, volume and age.
- **Solana wallet connection**: Phantom connect (`window.solana`) plus paste-any-address analysis.
- **Solana JSON-RPC**: `getBalance` and `getTokenAccountsByOwner` read live mainnet wallet state; holdings are priced with CoinGecko onchain token data and mapped to narratives.
- **Solana market scope**: movers, benchmark and recap are all scoped to the Solana Ecosystem category.

## Project structure

```
index.html          Page structure and sections
styles.css          Dark AlfaX TecH theme (green-on-black, judge-readable)
app.js              Data layer, renderers, recap generator, wallet lens
fallback-data.js    Real CoinGecko/GeckoTerminal snapshot (build-time) for offline/rate-limit fallback
.env.example        Configuration template (no real keys)
```

## Demo

- Live demo: https://alfax-narrative-radar.surge.sh (GitHub Pages: https://alfaxblackhat826-cpu.github.io/solana-narrative-radar/)
- Demo video (≤3 min): _add YouTube/Loom/X link here_

## Limitations & roadmap

- Category data is global CoinGecko category data; Solana-only depth comes from the ecosystem/meme categories, movers, and onchain sections. With Analyst access, `/onchain/pools/megafilter` and wallet PnL endpoints can deepen the Onchain Pulse and Wallet Lens.
- Public endpoints are rate-limited; the app caches for 5 minutes and falls back to a labeled snapshot. A production version would add a key-holding proxy and scheduled recap publishing.
- Roadmap: historical rotation (week-over-week share chart from category history), embeddable recap widgets for newsletters, and scheduled daily recap posting.

## License

MIT. Market data: Data provided by [CoinGecko](https://www.coingecko.com). On-chain data provided by [GeckoTerminal](https://www.geckoterminal.com). Powered by [CoinGecko API](https://www.coingecko.com/en/api/).

Not financial advice.
