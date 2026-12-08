"use strict";
/* Solana Narrative Radar — by AlfaX TecH
   Data: CoinGecko API (public or Pro with user key) + GeckoTerminal onchain + Solana RPC.
   Scores/labels computed here are this app's, not CoinGecko fields. */

const NARRATIVES = [
  { id: "solana-ecosystem", label: "Solana Ecosystem", blurb: "Benchmark: top-100 Solana Ecosystem markets aggregate (see Methodology).", benchmark: true },
  { id: "solana-meme-coins", label: "Solana Meme Coins", blurb: "Memecoins native to Solana — the retail temperature gauge." },
  { id: "ai-agents", label: "AI Agents", blurb: "Autonomous agents and agent frameworks across crypto." },
  { id: "artificial-intelligence", label: "Artificial Intelligence", blurb: "Broad AI sector: compute, models and AI infrastructure tokens." },
  { id: "depin", label: "DePIN", blurb: "Decentralized physical infrastructure networks." },
  { id: "decentralized-finance-defi", label: "DeFi", blurb: "Decentralized finance protocols and governance tokens." },
  { id: "liquid-staking", label: "Liquid Staking", blurb: "Liquid staking tokens and staking derivatives." },
  { id: "gaming", label: "Gaming (GameFi)", blurb: "Crypto gaming and metaverse tokens." },
  { id: "real-world-assets-rwa", label: "Real World Assets", blurb: "Tokenized real-world assets and RWA protocols." },
  { id: "payment-solutions", label: "Payment Solutions", blurb: "Crypto payment networks and processors." },
  { id: "oracle", label: "Oracle", blurb: "Oracle networks feeding offchain data onchain." },
  { id: "infrastructure", label: "Infrastructure", blurb: "Base-layer infrastructure and developer tooling tokens." }
];
const STABLES = new Set(["USDT","USDC","USDS","DAI","PYUSD","USDG","FDUSD","TUSD","USDE","SUSDE","USDC.E","EURC","USDD","FRAX","LUSD","GUSD","USDY","USDM","USD1","USD0","USDX"]);
const SYMBOL_NARRATIVE = {
  SOL:"Solana Ecosystem (core)", JUP:"DeFi", RAY:"DeFi", ORCA:"DeFi", DRIFT:"DeFi", KMNO:"DeFi", MNDE:"Liquid Staking", JITOSOL:"Liquid Staking", MSOL:"Liquid Staking", BSOL:"Liquid Staking",
  BONK:"Solana Meme Coins", WIF:"Solana Meme Coins", POPCAT:"Solana Meme Coins", MEW:"Solana Meme Coins", BOME:"Solana Meme Coins", SLERF:"Solana Meme Coins", FARTCOIN:"Solana Meme Coins", TRUMP:"Solana Meme Coins", PENGU:"Solana Meme Coins", PNUT:"Solana Meme Coins", GOAT:"AI Agents", AI16Z:"AI Agents", ZEREBRO:"AI Agents", ARC:"AI Agents", VIRTUAL:"AI Agents",
  RENDER:"Artificial Intelligence", RNDR:"Artificial Intelligence", IO:"DePIN", HNT:"DePIN", MOBILE:"DePIN", IOT:"DePIN", GRASS:"DePIN", PYTH:"Oracle", LINK:"Oracle", W:"Infrastructure", TNSR:"Gaming (GameFi)", ATLAS:"Gaming (GameFi)", STAR:"Gaming (GameFi)", AURORY:"Gaming (GameFi)", STEP:"Payment Solutions", USDC:"Stablecoin", USDT:"Stablecoin"
};

const state = {
  categories: [], global: null, solPrice: null, markets: [], trending: null,
  pools: { trending: [], new: [] }, poolTab: "trending",
  source: { categories: "…", global: "…", markets: "…", pools: "…" },
  recap: null, wallet: null
};
const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const forceSnapshot = params.get("snapshot") === "1";

function apiKey() { return (localStorage.getItem("snr_cg_key") || "").trim(); }
function useSnapshot() { return forceSnapshot || localStorage.getItem("snr_snapshot") === "1"; }
function cgBase() { return apiKey() ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3"; }
function cgHeaders() { const k = apiKey(); return k ? { "x-cg-pro-api-key": k, "Accept": "application/json" } : { "Accept": "application/json" }; }

const CACHE_TTL = 5 * 60 * 1000;
async function fetchJSON(url, headers, cacheKey) {
  if (cacheKey) {
    try {
      const raw = localStorage.getItem("snr_cache_" + cacheKey);
      if (raw) { const c = JSON.parse(raw); if (Date.now() - c.t < CACHE_TTL) return { data: c.d, from: "cache" }; }
    } catch (e) { /* ignore */ }
  }
  const res = await fetch(url, { headers: headers || { "Accept": "application/json" } });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const data = await res.json();
  if (cacheKey) { try { localStorage.setItem("snr_cache_" + cacheKey, JSON.stringify({ t: Date.now(), d: data })); } catch (e) { /* quota */ } }
  return { data, from: "live" };
}

function fmtUSD(v, digits) {
  if (v == null || isNaN(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e12) return "$" + (v / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
  return "$" + Number(v).toFixed(digits == null ? 2 : digits);
}
function fmtPrice(v) {
  if (v == null || isNaN(v)) return "—";
  if (v >= 100) return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (v >= 1) return "$" + v.toFixed(3);
  if (v >= 0.01) return "$" + v.toFixed(4);
  return "$" + Number(v).toPrecision(3);
}
function fmtPct(v, signed) {
  if (v == null || isNaN(v)) return "—";
  const s = (signed && v > 0 ? "+" : "") + Number(v).toFixed(2) + "%";
  return s;
}
function pctClass(v) { return v > 0 ? "pos" : v < 0 ? "neg" : ""; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function timeAgo(iso) {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (isNaN(ms)) return "—";
  const m = Math.floor(ms / 60000);
  if (m < 60) return m + "m";
  const h = Math.floor(m / 60);
  if (h < 48) return h + "h";
  return Math.floor(h / 24) + "d";
}
function sparklineSVG(prices, w, h, color) {
  if (!prices || prices.length < 2) return "";
  const min = Math.min.apply(null, prices), max = Math.max.apply(null, prices), range = (max - min) || 1;
  const pts = prices.map((p, i) => (i / (prices.length - 1) * w).toFixed(1) + "," + (h - 2 - (p - min) / range * (h - 4)).toFixed(1)).join(" ");
  return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><polyline fill="none" stroke="' + color + '" stroke-width="1.6" points="' + pts + '"/></svg>';
}

/* ---------- data loading ---------- */
async function loadAll(force) {
  setStatus("Loading…", "");
  if (force) { Object.keys(localStorage).filter(k => k.startsWith("snr_cache_")).forEach(k => localStorage.removeItem(k)); }
  const F = window.FALLBACK_DATA || {};
  if (useSnapshot()) {
    state.categories = F.categories || []; state.global = F.global || null;
    state.markets = F.solana_markets || []; state.trending = F.trending || null;
    state.pools.trending = normalizePools(F.gt_trending_pools); state.pools.new = normalizePools(F.gt_new_pools);
    state.source = { categories: "snapshot", global: "snapshot", markets: "snapshot", pools: "snapshot" };
    finishLoad("Snapshot · " + new Date(F.captured_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " UTC");
    return;
  }
  const base = cgBase(), hdrs = cgHeaders();
  const jobs = [
    fetchJSON(base + "/coins/categories", hdrs, "categories").then(r => { state.categories = r.data; state.source.categories = r.from; }).catch(() => { state.categories = F.categories || []; state.source.categories = "snapshot"; }),
    fetchJSON(base + "/global", hdrs, "global").then(r => { state.global = r.data.data; state.source.global = r.from; }).catch(() => { state.global = F.global || null; state.source.global = "snapshot"; }),
    fetchJSON(base + "/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h,7d", hdrs, "markets").then(r => { state.markets = r.data; state.source.markets = r.from; }).catch(() => { state.markets = F.solana_markets || []; state.source.markets = "snapshot"; }),
    fetchJSON(base + "/search/trending", hdrs, "trending").then(r => { state.trending = r.data; }).catch(() => { state.trending = F.trending || null; }),
    loadPools("trending").then(p => { state.pools.trending = p.list; state.source.pools = p.from; }).catch(() => { state.pools.trending = normalizePools(F.gt_trending_pools); state.source.pools = "snapshot"; }),
    loadPools("new").then(p => { state.pools.new = p.list; }).catch(() => { state.pools.new = normalizePools(F.gt_new_pools); })
  ];
  await Promise.all(jobs);
  const sol = state.markets.find(m => m.id === "solana");
  state.solPrice = sol ? sol.current_price : null;
  const snapCount = Object.values(state.source).filter(v => v === "snapshot").length;
  finishLoad(snapCount === 0 ? "Live data" : snapCount < 4 ? "Live + snapshot fallback" : "Snapshot fallback");
}

async function loadPools(kind) {
  const path = kind === "trending" ? "trending_pools" : "new_pools";
  if (apiKey()) {
    const r = await fetchJSON("https://pro-api.coingecko.com/api/v3/onchain/networks/solana/" + path + "?include=base_token,quote_token,dex", cgHeaders(), "pools_" + kind);
    return { list: normalizePools(r.data), from: r.from };
  }
  const r = await fetchJSON("https://api.geckoterminal.com/api/v2/networks/solana/" + path + "?page=1&include=base_token,quote_token,dex", { "Accept": "application/json" }, "pools_" + kind);
  return { list: normalizePools(r.data), from: r.from };
}

function normalizePools(payload) {
  if (!payload || !Array.isArray(payload.data)) return [];
  const inc = {};
  (payload.included || []).forEach(i => { inc[i.type + ":" + i.id] = i; });
  return payload.data.map(p => {
    const a = p.attributes || {};
    const dexId = p.relationships && p.relationships.dex && p.relationships.dex.data ? p.relationships.dex.data.id : "";
    const dex = inc["dex:" + dexId];
    return {
      address: a.address || p.id,
      name: a.name || "—",
      dex: dex ? (dex.attributes.name || dexId) : dexId,
      price: parseFloat(a.base_token_price_usd),
      change24h: a.price_change_percentage ? parseFloat(a.price_change_percentage.h24) : NaN,
      change1h: a.price_change_percentage ? parseFloat(a.price_change_percentage.h1) : NaN,
      liquidity: parseFloat(a.reserve_in_usd),
      volume24h: a.volume_usd ? parseFloat(a.volume_usd.h24) : NaN,
      createdAt: a.pool_created_at,
      url: "https://www.geckoterminal.com/solana/pools/" + (a.address || "")
    };
  });
}

function setStatus(text, cls) {
  const el = $("#dataStatus");
  el.textContent = text;
  el.className = "status-pill" + (cls ? " " + cls : "");
}
function finishLoad(label) {
  const F = window.FALLBACK_DATA || {};
  const isSnap = label.startsWith("Snapshot");
  setStatus(label, isSnap ? "snapshot" : "live");
  $("#updatedAt").textContent = isSnap && F.captured_at
    ? "Snapshot captured " + new Date(F.captured_at).toISOString().slice(0, 16).replace("T", " ") + " UTC — live API unreachable or snapshot mode on"
    : "Updated " + new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
  renderAll();
}

/* ---------- narratives ---------- */
/* CoinGecko's /coins/categories returns null market data for ecosystem categories
   (incl. solana-ecosystem), so the benchmark is computed from the top-100
   Solana Ecosystem markets: summed market cap/volume and mcap-weighted 24h change. */
function computeBenchmark() {
  const mk = state.markets || [];
  if (!mk.length) return null;
  let mcap = 0, vol = 0, weighted = 0;
  mk.forEach(m => {
    const mc = m.market_cap || 0;
    mcap += mc; vol += m.total_volume || 0;
    weighted += mc * (m.price_change_percentage_24h || 0);
  });
  return { mcap, volume: vol, change: mcap ? weighted / mcap : 0 };
}
function narrativeRows() {
  const benchCat = state.categories.find(c => c.id === "solana-ecosystem");
  const computed = computeBenchmark();
  const benchChange = benchCat && benchCat.market_cap_change_24h != null ? benchCat.market_cap_change_24h : (computed ? computed.change : 0);
  const totalMcap = state.global && state.global.total_market_cap ? state.global.total_market_cap.usd : null;
  return NARRATIVES.map(n => {
    const c = state.categories.find(x => x.id === n.id);
    if (!c) return null;
    let mcap = c.market_cap, change = c.market_cap_change_24h, volume = c.volume_24h;
    if (n.benchmark && (mcap == null || change == null) && computed) { mcap = computed.mcap; change = computed.change; volume = computed.volume; }
    if (mcap == null) return null;
    const volRatio = mcap ? (volume / mcap) * 100 : 0;
    const delta = (change || 0) - benchChange;
    const score = Math.round(clamp(50 + clamp((change || 0) * 3, -25, 25) + clamp(volRatio * 1.5, 0, 15) + clamp(delta * 2, -10, 10), 0, 100));
    return {
      ...n, mcap, change, volume,
      share: totalMcap ? (mcap / totalMcap) * 100 : null,
      volRatio, delta, score, topCoins: (c.top_3_coins || [])
    };
  }).filter(Boolean);
}
function badgeFor(score) {
  if (score >= 65) return ["Heating", "heating"];
  if (score >= 55) return ["Warm", "warm"];
  if (score >= 45) return ["Neutral", "neutral"];
  if (score >= 35) return ["Cooling", "cooling"];
  return ["Cold", "cold"];
}
function renderNarratives() {
  const rows = narrativeRows();
  const sort = $("#narrativeSort").value;
  const key = { momentum: "score", delta: "delta", mcap: "mcap", change: "change", volume: "volume" }[sort] || "score";
  const sorted = [...rows].sort((a, b) => (b[key] || 0) - (a[key] || 0));
  // chart (by delta)
  const byDelta = [...rows].sort((a, b) => b.delta - a.delta);
  const maxAbs = Math.max(1, ...byDelta.map(r => Math.abs(r.delta)));
  $("#rotationChart").innerHTML = "<h3>Rotation Δ vs Solana Ecosystem (24h, percentage points)</h3>" + byDelta.map(r => {
    const w = Math.abs(r.delta) / maxAbs * 48;
    const left = r.delta >= 0 ? 50 : 50 - w;
    const color = r.benchmark ? "#39d5e8" : r.delta >= 0 ? "#00e67a" : "#ff5c6c";
    return '<div class="delta-row"><span class="delta-name">' + esc(r.label) + '</span><span class="delta-track"><span class="delta-zero"></span><span class="delta-bar" style="left:' + left + '%;width:' + w + '%;background:' + color + '"></span></span><span class="delta-val ' + pctClass(r.delta) + '">' + (r.benchmark ? "benchmark" : fmtPct(r.delta, true)) + "</span></div>";
  }).join("");
  $("#narrativeGrid").innerHTML = sorted.map(r => {
    const [bLabel, bCls] = badgeFor(r.score);
    const fill = r.score >= 55 ? "#00e67a" : r.score >= 45 ? "#39d5e8" : r.score >= 35 ? "#ffb84d" : "#ff5c6c";
    return '<article class="ncard' + (r.benchmark ? " benchmark" : "") + '">' +
      '<div class="nhead"><span class="nname">' + esc(r.label) + '</span>' + (r.benchmark ? '<span class="badge bench">BENCHMARK</span>' : '<span class="badge ' + bCls + '">' + bLabel + "</span>") + "</div>" +
      '<p class="nblurb">' + esc(r.blurb) + "</p>" +
      '<div class="nrow"><span>Market cap</span><b>' + fmtUSD(r.mcap) + "</b></div>" +
      '<div class="nrow"><span>24h change</span><b class="' + pctClass(r.change) + '">' + fmtPct(r.change, true) + "</b></div>" +
      '<div class="nrow"><span>Rotation Δ</span><b class="' + pctClass(r.delta) + '">' + (r.benchmark ? "—" : fmtPct(r.delta, true)) + "</b></div>" +
      '<div class="nrow"><span>Volume 24h</span><b>' + fmtUSD(r.volume) + "</b></div>" +
      '<div class="nrow"><span>Share of total mcap</span><b>' + (r.share == null ? "—" : r.share.toFixed(2) + "%") + "</b></div>" +
      '<div class="score-ring"><span class="score-num" style="color:' + fill + '">' + r.score + '</span><span class="score-bar"><span class="score-fill" style="width:' + r.score + "%;background:" + fill + '"></span></span></div>' +
      '<div class="nrow"><span>Momentum Score (ours)</span><b>' + bLabel + "</b></div>" +
      "</article>";
  }).join("");
  const nonBench = rows.filter(r => !r.benchmark);
  const heating = nonBench.filter(r => r.score >= 55).length;
  const cooling = nonBench.filter(r => r.score < 45).length;
  $("#breadthNote").textContent = "Breadth: " + heating + " heating/warm · " + cooling + " cooling/cold of " + nonBench.length + " narratives";
  $("#rotationNote").textContent = rotationNote(rows);
  return rows;
}
function rotationNote(rows) {
  const bench = rows.find(r => r.benchmark);
  const nb = rows.filter(r => !r.benchmark);
  if (!bench || !nb.length) return "—";
  const hot = [...nb].sort((a, b) => b.delta - a.delta)[0];
  const cold = [...nb].sort((a, b) => a.delta - b.delta)[0];
  const volLeader = [...nb].sort((a, b) => b.volRatio - a.volRatio)[0];
  return "Solana Ecosystem market cap moved " + fmtPct(bench.change, true) + " in 24h to " + fmtUSD(bench.mcap) + ". " +
    "Capital rotated most strongly into " + hot.label + " (Rotation Δ " + fmtPct(hot.delta, true) + ", Momentum " + hot.score + "/100), " +
    "while " + cold.label + " lagged (Δ " + fmtPct(cold.delta, true) + ", Momentum " + cold.score + "/100). " +
    volLeader.label + " shows the highest turnover at " + volLeader.volRatio.toFixed(1) + "% of its market cap traded in 24h — " +
    (hot.delta > 1 ? "rotation is decisive, not noise: the leading narrative is outperforming the benchmark by more than a full point." :
      hot.delta > 0 ? "rotation is mild; the leader's edge over the benchmark is under one point, so treat the signal as early." :
        "no narrative is beating the benchmark today — a defensive tape where the ecosystem itself is the strongest story.");
}

/* ---------- market strip & movers ---------- */
function renderMarketStrip() {
  const g = state.global || {};
  const sol = state.markets.find(m => m.id === "solana");
  const ecoCat = state.categories.find(c => c.id === "solana-ecosystem");
  const ecoComputed = computeBenchmark();
  const eco = ecoCat && ecoCat.market_cap != null ? { market_cap: ecoCat.market_cap, market_cap_change_24h: ecoCat.market_cap_change_24h }
    : ecoComputed ? { market_cap: ecoComputed.mcap, market_cap_change_24h: ecoComputed.change } : null;
  const stats = [
    { label: "Total Market Cap", value: fmtUSD(g.total_market_cap && g.total_market_cap.usd), sub: '<span class="' + pctClass(g.market_cap_change_percentage_24h_usd) + '">' + fmtPct(g.market_cap_change_percentage_24h_usd, true) + " (24h)</span>" },
    { label: "BTC Dominance", value: g.market_cap_percentage ? g.market_cap_percentage.btc.toFixed(1) + "%" : "—", sub: "ETH " + (g.market_cap_percentage ? g.market_cap_percentage.eth.toFixed(1) + "%" : "—") },
    { label: "SOL Price", value: sol ? fmtPrice(sol.current_price) : "—", sub: sol ? '<span class="' + pctClass(sol.price_change_percentage_24h) + '">' + fmtPct(sol.price_change_percentage_24h, true) + " (24h)</span>" : "" },
    { label: "Solana Ecosystem Mcap", value: eco ? fmtUSD(eco.market_cap) : "—", sub: eco ? '<span class="' + pctClass(eco.market_cap_change_24h) + '">' + fmtPct(eco.market_cap_change_24h, true) + " (24h)</span>" : "" },
    { label: "24h Volume (global)", value: fmtUSD(g.total_volume && g.total_volume.usd), sub: (g.active_cryptocurrencies ? g.active_cryptocurrencies.toLocaleString() + " active coins" : "") }
  ];
  $("#marketStrip").innerHTML = stats.map(s => '<div class="stat"><div class="label">' + s.label + '</div><div class="value">' + s.value + '</div><div class="sub">' + s.sub + "</div></div>").join("");
}
function moverRow(m) {
  const chg = m.price_change_percentage_24h;
  const spark = m.sparkline_in_7d ? sparklineSVG(m.sparkline_in_7d.price, 64, 20, chg >= 0 ? "#00e67a" : "#ff5c6c") : "";
  return '<div class="mover">' + (m.image ? '<img src="' + esc(m.image) + '" alt="" onerror="this.style.display=\'none\'">' : "") +
    '<div><div class="msym">' + esc((m.symbol || "").toUpperCase()) + '</div><div class="mname">' + esc(m.name) + "</div></div>" +
    spark +
    '<div class="mright"><div class="mprice">' + fmtPrice(m.current_price) + '</div><div class="mchg ' + pctClass(chg) + '">' + fmtPct(chg, true) + "</div></div></div>";
}
function renderMovers() {
  const clean = state.markets.filter(m => !STABLES.has((m.symbol || "").toUpperCase()) && m.price_change_percentage_24h != null);
  const gainers = [...clean].sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h).slice(0, 6);
  const losers = [...clean].sort((a, b) => a.price_change_percentage_24h - b.price_change_percentage_24h).slice(0, 6);
  $("#gainersList").innerHTML = gainers.map(moverRow).join("") || '<p class="loading">No data</p>';
  $("#losersList").innerHTML = losers.map(moverRow).join("") || '<p class="loading">No data</p>';
  const coins = (state.trending && state.trending.coins) || [];
  $("#trendingList").innerHTML = coins.slice(0, 7).map((c, i) => {
    const it = c.item;
    const chg = it.data && it.data.price_change_percentage_24h ? it.data.price_change_percentage_24h.usd : null;
    return '<div class="mover"><span class="msym">#' + (i + 1) + "</span>" + (it.small ? '<img src="' + esc(it.small) + '" alt="" onerror="this.style.display=\'none\'">' : "") +
      '<div><div class="msym">' + esc(it.symbol) + '</div><div class="mname">' + esc(it.name) + "</div></div>" +
      '<div class="mright"><div class="mprice">' + (it.data ? fmtPrice(parseFloat(it.data.price)) : "—") + '</div><div class="mchg ' + pctClass(chg) + '">' + fmtPct(chg, true) + "</div></div></div>";
  }).join("") || '<p class="loading">No data</p>';
  return { gainers, losers };
}

/* ---------- onchain pulse ---------- */
function renderPools() {
  let list = state.pools[state.poolTab] || [];
  if (state.poolTab === "new" && $("#freshLiquidToggle").checked) {
    list = list.filter(p => p.liquidity >= 10000);
  }
  const totalLiq = list.reduce((s, p) => s + (p.liquidity || 0), 0);
  const totalVol = list.reduce((s, p) => s + (p.volume24h || 0), 0);
  $("#poolSummary").textContent = list.length + " pools shown · combined liquidity " + fmtUSD(totalLiq) + " · combined 24h volume " + fmtUSD(totalVol) +
    (state.poolTab === "new" ? " · " + list.filter(p => p.liquidity >= 10000).length + " with liquidity ≥ $10k" : "");
  $("#poolBody").innerHTML = list.slice(0, 20).map(p => {
    const vl = p.liquidity ? (p.volume24h / p.liquidity) : NaN;
    return "<tr><td class='pool-name'>" + esc(p.name) + "</td><td><span class='dex-tag'>" + esc(p.dex || "—") + "</span></td><td>" + fmtPrice(p.price) +
      "</td><td class='" + pctClass(p.change24h) + "'>" + fmtPct(p.change24h, true) + "</td><td>" + fmtUSD(p.liquidity) + "</td><td>" + fmtUSD(p.volume24h) +
      "</td><td>" + (isNaN(vl) ? "—" : vl.toFixed(2) + "×") + "</td><td>" + timeAgo(p.createdAt) + "</td><td><a href='" + esc(p.url) + "' target='_blank' rel='noopener'>View ↗</a></td></tr>";
  }).join("") || '<tr><td colspan="9" class="loading">No pool data</td></tr>';
}

/* ---------- recap generator ---------- */
function buildRecap(rows, movers) {
  const bench = rows.find(r => r.benchmark);
  const nb = rows.filter(r => !r.benchmark);
  const hot = [...nb].sort((a, b) => b.delta - a.delta)[0];
  const cold = [...nb].sort((a, b) => a.delta - b.delta)[0];
  const g = movers.gainers[0], l = movers.losers[0];
  const topPool = [...(state.pools.trending || [])].sort((a, b) => (b.volume24h || 0) - (a.volume24h || 0))[0];
  const freshLiquid = (state.pools.new || []).filter(p => p.liquidity >= 10000);
  const dateStr = new Date().toISOString().slice(0, 10);
  const sol = state.markets.find(m => m.id === "solana");
  const breadthPos = nb.filter(r => r.change > 0).length;
  const headline = hot.delta > 0.5
    ? hot.label + " leads Solana rotation as " + cold.label + " cools"
    : bench.change >= 0 ? "Solana holds firm; rotation stays selective" : "Defensive tape: Solana narratives slide together";
  const bullets = [
    "Solana Ecosystem mcap " + fmtUSD(bench.mcap) + " (" + fmtPct(bench.change, true) + " 24h)" + (sol ? "; SOL at " + fmtPrice(sol.current_price) + " (" + fmtPct(sol.price_change_percentage_24h, true) + ")" : "") + ".",
    "Hottest narrative: " + hot.label + " — Rotation Δ " + fmtPct(hot.delta, true) + ", Momentum " + hot.score + "/100 (" + badgeFor(hot.score)[0] + ").",
    "Coldest narrative: " + cold.label + " — Rotation Δ " + fmtPct(cold.delta, true) + ", Momentum " + cold.score + "/100 (" + badgeFor(cold.score)[0] + ").",
    g ? "Top Solana mover: " + g.symbol.toUpperCase() + " " + fmtPct(g.price_change_percentage_24h, true) + " to " + fmtPrice(g.current_price) + (l ? "; weakest: " + l.symbol.toUpperCase() + " " + fmtPct(l.price_change_percentage_24h, true) + "." : ".") : "Movers unavailable.",
    topPool ? "Onchain: " + topPool.name + " leads trending pools with " + fmtUSD(topPool.volume24h) + " 24h volume on " + fmtUSD(topPool.liquidity) + " liquidity; " + freshLiquid.length + " fresh pool" + (freshLiquid.length === 1 ? "" : "s") + " launched with ≥$10k liquidity." : "Onchain pool data unavailable.",
    "Breadth: " + breadthPos + " of " + nb.length + " narratives green on the day — " + (breadthPos >= nb.length * 0.6 ? "broad participation behind the move." : breadthPos >= nb.length * 0.4 ? "mixed tape; selectivity matters." : "narrow tape; most sectors still defensive.")
  ];
  const thread = [
    "1/ Solana Daily Recap — " + dateStr + "\n\n" + headline + ".\n\nSolana Ecosystem: " + fmtUSD(bench.mcap) + " (" + fmtPct(bench.change, true) + " 24h)" + (sol ? " · SOL " + fmtPrice(sol.current_price) + " (" + fmtPct(sol.price_change_percentage_24h, true) + ")" : ""),
    "2/ Narrative rotation\n\n🔥 Hottest: " + hot.label + " (Δ " + fmtPct(hot.delta, true) + " vs ecosystem, Momentum " + hot.score + "/100)\n❄️ Coldest: " + cold.label + " (Δ " + fmtPct(cold.delta, true) + ", Momentum " + cold.score + "/100)\n\nΔ = narrative 24h change minus Solana Ecosystem 24h change.",
    "3/ Movers\n\n" + (g ? "▲ " + g.symbol.toUpperCase() + " " + fmtPct(g.price_change_percentage_24h, true) + " → " + fmtPrice(g.current_price) : "") + (l ? "\n▼ " + l.symbol.toUpperCase() + " " + fmtPct(l.price_change_percentage_24h, true) + " → " + fmtPrice(l.current_price) : "") + "\n\nBreadth: " + breadthPos + "/" + nb.length + " narratives green.",
    "4/ Onchain pulse\n\n" + (topPool ? topPool.name + " leads Solana trending pools: " + fmtUSD(topPool.volume24h) + " volume, " + fmtUSD(topPool.liquidity) + " liquidity.\n" + freshLiquid.length + " fresh pool" + (freshLiquid.length === 1 ? "" : "s") + " launched with ≥$10k liquidity." : "Pool data unavailable today."),
    "5/ Generated with Solana Narrative Radar by AlfaX TecH.\nData provided by CoinGecko · On-chain data provided by GeckoTerminal.\n\n#Solana #Crypto #CoinGeckoAPI"
  ];
  const md = "# Solana Daily Recap — " + dateStr + "\n\n**" + headline + "**\n\n" + bullets.map(b => "- " + b).join("\n") +
    "\n\n## Narrative table\n\n| Narrative | Mcap | 24h | Rotation Δ | Momentum |\n|---|---|---|---|---|\n" +
    rows.map(r => "| " + r.label + " | " + fmtUSD(r.mcap) + " | " + fmtPct(r.change, true) + " | " + (r.benchmark ? "benchmark" : fmtPct(r.delta, true)) + " | " + r.score + " |").join("\n") +
    "\n\n_Data provided by CoinGecko · On-chain data provided by GeckoTerminal. Momentum Score computed by Solana Narrative Radar (not a CoinGecko field). Not financial advice._\n";
  return { headline, bullets, thread, md, dateStr, hot, cold, bench, g, l, topPool, freshLiquid: freshLiquid.length, breadthPos, nbCount: nb.length, sol };
}
function drawRecapCard(rc) {
  const cv = $("#recapCanvas"), ctx = cv.getContext("2d");
  const W = 1200, H = 675;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#06120b"); grad.addColorStop(1, "#0a1f14");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#00e67a"; ctx.lineWidth = 3; ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.fillStyle = "#00e67a"; ctx.font = "700 26px Inter, system-ui, sans-serif";
  ctx.fillText("◎ SOLANA NARRATIVE RADAR", 56, 78);
  ctx.fillStyle = "#93a89b"; ctx.font = "400 20px Inter, system-ui, sans-serif";
  ctx.fillText("Daily Recap · " + rc.dateStr + " · by AlfaX TecH", 56, 110);
  ctx.fillStyle = "#ffffff"; ctx.font = "800 44px Inter, system-ui, sans-serif";
  wrapText(ctx, rc.headline, 56, 175, W - 112, 52, 2);
  const rows = [
    ["Solana Ecosystem", fmtUSD(rc.bench.mcap) + "  (" + fmtPct(rc.bench.change, true) + ")"],
    ["🔥 Hottest: " + rc.hot.label, "Δ " + fmtPct(rc.hot.delta, true) + " · Momentum " + rc.hot.score + "/100"],
    ["❄️ Coldest: " + rc.cold.label, "Δ " + fmtPct(rc.cold.delta, true) + " · Momentum " + rc.cold.score + "/100"],
    rc.g ? ["Top mover: " + rc.g.symbol.toUpperCase(), fmtPct(rc.g.price_change_percentage_24h, true) + " → " + fmtPrice(rc.g.current_price)] : null,
    rc.topPool ? ["Onchain leader: " + rc.topPool.name, fmtUSD(rc.topPool.volume24h) + " vol · " + rc.freshLiquid + " fresh liquid pool" + (rc.freshLiquid === 1 ? "" : "s")] : null,
    ["Breadth", rc.breadthPos + "/" + rc.nbCount + " narratives green"]
  ].filter(Boolean);
  let y = 300;
  ctx.font = "400 24px Inter, system-ui, sans-serif";
  rows.forEach(([k, v]) => {
    ctx.fillStyle = "#93a89b"; ctx.fillText(k, 56, y);
    ctx.fillStyle = "#e8f2ec"; ctx.font = "700 24px Inter, system-ui, sans-serif";
    ctx.fillText(v, 560, y);
    ctx.font = "400 24px Inter, system-ui, sans-serif";
    y += 46;
  });
  ctx.fillStyle = "#5f7267"; ctx.font = "400 18px Inter, system-ui, sans-serif";
  ctx.fillText("Data provided by CoinGecko · On-chain data provided by GeckoTerminal · Momentum Score by Solana Narrative Radar", 56, H - 44);
}
function wrapText(ctx, text, x, y, maxW, lh, maxLines) {
  const words = text.split(" "); let line = "", lines = 0;
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, y); y += lh; lines++; line = w; if (lines >= maxLines) return; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, y);
}
function renderRecap(rows, movers) {
  const rc = buildRecap(rows, movers);
  state.recap = rc;
  $("#recapHeadline").textContent = rc.headline;
  $("#recapBullets").innerHTML = rc.bullets.map(b => "<li>" + esc(b) + "</li>").join("");
  $("#threadPreview").textContent = rc.thread.join("\n\n———\n\n");
  drawRecapCard(rc);
}

/* ---------- wallet lens ---------- */
const RPC_URL = "https://api.mainnet-beta.solana.com";
async function rpc(method, params) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(RPC_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: ctrl.signal });
    if (!res.ok) throw new Error("RPC HTTP " + res.status);
    const j = await res.json();
    if (j.error) throw new Error(j.error.message || "RPC error");
    return j.result;
  } finally { clearTimeout(timer); }
}
function validSolanaAddress(a) { return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a); }
async function analyzeWallet(address) {
  const status = $("#walletStatus");
  address = (address || "").trim();
  if (!validSolanaAddress(address)) { status.textContent = "That does not look like a valid Solana address (base58, 32–44 chars)."; return; }
  status.textContent = "Reading wallet on Solana mainnet…";
  $("#walletResult").innerHTML = "";
  try {
    const bal = await rpc("getBalance", [address]);
    const solBal = bal.value / 1e9;
    // Token accounts: prefer CoinGecko wallet balances (Analyst key, top-50 by value);
    // otherwise Solana RPC. Token-heavy program wallets can return huge RPC payloads,
    // so failures degrade to a SOL-only view instead of failing the whole analysis.
    let priced = [], tokenNote = "";
    let gotTokens = false;
    if (apiKey()) {
      try {
        const r = await fetchJSON("https://pro-api.coingecko.com/api/v3/onchain/wallets/" + address + "/balances?networks=solana", cgHeaders(), null);
        const list = (r.data.data && r.data.data.attributes && r.data.data.attributes.balances) || [];
        priced = list.filter(b => b.address !== "11111111111111111111111111111111").slice(0, 20).map(b => ({
          mint: b.address, symbol: (b.symbol || "?").toUpperCase(), name: b.name || (b.address || "").slice(0, 8) + "…",
          amount: parseFloat(b.balance) || 0, price: parseFloat(b.price_usd),
          value: b.value_usd == null ? null : parseFloat(b.value_usd),
          change24h: b.price_change_percentage ? parseFloat(b.price_change_percentage.h24) : NaN
        })).filter(h => h.amount > 0);
        gotTokens = true;
      } catch (e) { tokenNote = "CoinGecko wallet balances unavailable; fell back to Solana RPC. "; }
    }
    if (!gotTokens) {
      try {
        const tokenAccs = await rpc("getTokenAccountsByOwner", [address, { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" }, { encoding: "jsonParsed" }]);
        const holdings = (tokenAccs.value || []).map(t => {
          const info = t.account.data.parsed.info;
          return { mint: info.mint, amount: info.tokenAmount.uiAmount || 0 };
        }).filter(h => h.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 20);
        if (holdings.length) {
          const addrs = holdings.map(h => h.mint).join(",");
          try {
            const url = apiKey()
              ? "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/multi/" + addrs
              : "https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/" + addrs;
            const r = await fetchJSON(url, apiKey() ? cgHeaders() : { "Accept": "application/json" }, null);
            const map = {};
            (r.data.data || []).forEach(t => { map[t.attributes.address] = t.attributes; });
            priced = holdings.map(h => {
              const a = map[h.mint] || {};
              const price = parseFloat(a.price_usd);
              return { ...h, symbol: (a.symbol || "?").toUpperCase(), name: a.name || h.mint.slice(0, 8) + "…", price, value: isNaN(price) ? null : price * h.amount, change24h: a.price_change_percentage ? parseFloat(a.price_change_percentage.h24) : NaN };
            });
          } catch (e) {
            priced = holdings.map(h => ({ ...h, symbol: "?", name: h.mint.slice(0, 8) + "…", price: NaN, value: null, change24h: NaN }));
            tokenNote = "Token pricing unavailable right now; amounts shown unpriced. ";
          }
        }
        gotTokens = true;
      } catch (e) {
        tokenNote = "Token list could not be loaded (very large wallet or busy public RPC) — showing SOL balance only. Add a CoinGecko Analyst key for server-side wallet balances. ";
      }
    }
    const solRow = state.markets.find(m => m.id === "solana");
    const solValue = solRow ? solBal * solRow.current_price : null;
    const all = [{ mint: "SOL", symbol: "SOL", name: "Solana", amount: solBal, price: solRow ? solRow.current_price : NaN, value: solValue, change24h: solRow ? solRow.price_change_percentage_24h : NaN },
      ...priced].filter(h => h.amount > 0);
    const total = all.reduce((s, h) => s + (h.value || 0), 0);
    const exposure = {};
    all.forEach(h => { const n = SYMBOL_NARRATIVE[h.symbol] || "Other / Unmapped"; exposure[n] = (exposure[n] || 0) + (h.value || 0); });
    const expRows = Object.entries(exposure).sort((a, b) => b[1] - a[1]);
    const rows = narrativeRows();
    const hot = rows.filter(r => !r.benchmark).sort((a, b) => b.delta - a.delta)[0];
    const aligned = hot && exposure[hot.label] ? (exposure[hot.label] / (total || 1)) * 100 : 0;
    status.textContent = tokenNote + "Wallet " + address.slice(0, 6) + "…" + address.slice(-4) + " · " + solBal.toFixed(4) + " SOL · " + priced.length + " token accounts priced via CoinGecko onchain data.";
    $("#walletResult").innerHTML =
      '<div class="stat" style="max-width:340px"><div class="label">Estimated wallet value</div><div class="value">' + fmtUSD(total) + '</div><div class="sub">' + solBal.toFixed(4) + " SOL + " + priced.length + " tokens</div></div>" +
      "<h3 style='margin-top:16px'>Narrative exposure</h3>" +
      expRows.map(([n, v]) => '<div class="exposure-row"><span>' + esc(n) + '</span><span class="exposure-track"><span class="exposure-fill" style="width:' + (total ? (v / total) * 100 : 0) + '%"></span></span><span>' + (total ? ((v / total) * 100).toFixed(1) + "%" : "—") + "</span></div>").join("") +
      (hot ? '<p class="panel-sub">Rotation alignment: <strong>' + aligned.toFixed(1) + "%</strong> of this wallet sits in today's hottest narrative (" + esc(hot.label) + ", Δ " + fmtPct(hot.delta, true) + "). " + (aligned >= 25 ? "Well aligned with current rotation." : aligned > 0 ? "Some exposure, but rotation is mostly elsewhere today." : "No exposure to today's leading narrative.") + "</p>" : "") +
      '<table class="holding-table"><thead><tr><th>Token</th><th>Amount</th><th>Price</th><th>24h</th><th>Value</th><th>Narrative</th></tr></thead><tbody>' +
      all.sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 12).map(h => "<tr><td><b>" + esc(h.symbol) + "</b> <span style='color:var(--faint)'>" + esc(h.name) + "</span></td><td>" + Number(h.amount).toLocaleString("en-US", { maximumFractionDigits: 4 }) + "</td><td>" + fmtPrice(h.price) + "</td><td class='" + pctClass(h.change24h) + "'>" + fmtPct(h.change24h, true) + "</td><td>" + fmtUSD(h.value) + "</td><td>" + esc(SYMBOL_NARRATIVE[h.symbol] || "Other / Unmapped") + "</td></tr>").join("") +
      "</tbody></table><p class='mini-attr'>Balances via Solana JSON-RPC; prices via CoinGecko onchain token data. Narrative mapping is this app's curated symbol map.</p>";
    state.wallet = { address, solBal, total };
  } catch (e) {
    status.textContent = "Could not read that wallet: " + e.message + ". Public RPC may be rate-limited — wait a few seconds and retry.";
  }
}
async function connectPhantom() {
  const status = $("#walletStatus");
  const provider = window.solana && window.solana.isPhantom ? window.solana : null;
  if (!provider) { status.textContent = "Phantom wallet not detected in this browser. Install Phantom, or paste an address above — analysis works either way."; return; }
  try {
    const resp = await provider.connect();
    const addr = resp.publicKey.toString();
    $("#walletInput").value = addr;
    $("#connectBtn").textContent = addr.slice(0, 4) + "…" + addr.slice(-4);
    analyzeWallet(addr);
  } catch (e) {
    status.textContent = "Wallet connection was declined. You can still paste any address to analyze it read-only.";
  }
}

/* ---------- render orchestration & events ---------- */
function renderAll() {
  renderMarketStrip();
  const rows = renderNarratives();
  const movers = renderMovers();
  renderPools();
  renderRecap(rows, movers);
}
function copyText(text, label) {
  const done = () => { $("#copyStatus").textContent = label + " copied to clipboard."; };
  if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done)); }
  else fallbackCopy(text, done);
}
function fallbackCopy(text, done) {
  const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); done(); } catch (e) { $("#copyStatus").textContent = "Copy failed — select the preview text manually."; }
  ta.remove();
}
function init() {
  $("#refreshBtn").addEventListener("click", () => loadAll(true));
  $("#narrativeSort").addEventListener("change", () => { const rows = renderNarratives(); renderRecap(rows, renderMovers()); });
  $("#tabTrending").addEventListener("click", () => { state.poolTab = "trending"; $("#tabTrending").classList.add("active"); $("#tabNew").classList.remove("active"); renderPools(); });
  $("#tabNew").addEventListener("click", () => { state.poolTab = "new"; $("#tabNew").classList.add("active"); $("#tabTrending").classList.remove("active"); renderPools(); });
  $("#freshLiquidToggle").addEventListener("change", renderPools);
  $("#regenBtn").addEventListener("click", () => renderRecap(narrativeRows(), renderMovers()));
  $("#downloadPngBtn").addEventListener("click", () => {
    $("#recapCanvas").toBlob(b => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "solana-daily-recap-" + (state.recap ? state.recap.dateStr : "today") + ".png";
      a.click(); URL.revokeObjectURL(a.href);
    }, "image/png");
  });
  $("#copyThreadBtn").addEventListener("click", () => state.recap && copyText(state.recap.thread.join("\n\n"), "X thread"));
  $("#copyMdBtn").addEventListener("click", () => state.recap && copyText(state.recap.md, "Markdown recap"));
  $("#walletAnalyzeBtn").addEventListener("click", () => analyzeWallet($("#walletInput").value));
  $("#walletInput").addEventListener("keydown", e => { if (e.key === "Enter") analyzeWallet($("#walletInput").value); });
  $("#walletConnectBtn").addEventListener("click", connectPhantom);
  $("#connectBtn").addEventListener("click", connectPhantom);
  // settings
  const modal = $("#settingsModal");
  $("#settingsBtn").addEventListener("click", () => { $("#apiKeyInput").value = apiKey(); $("#snapshotToggle").checked = useSnapshot(); modal.classList.remove("hidden"); });
  $("#closeSettingsBtn").addEventListener("click", () => modal.classList.add("hidden"));
  $("#saveKeyBtn").addEventListener("click", () => {
    const k = $("#apiKeyInput").value.trim();
    if (k) localStorage.setItem("snr_cg_key", k); else localStorage.removeItem("snr_cg_key");
    localStorage.setItem("snr_snapshot", $("#snapshotToggle").checked ? "1" : "0");
    modal.classList.add("hidden"); loadAll(true);
  });
  $("#clearKeyBtn").addEventListener("click", () => { localStorage.removeItem("snr_cg_key"); $("#apiKeyInput").value = ""; modal.classList.add("hidden"); loadAll(true); });
  modal.addEventListener("click", e => { if (e.target === modal) modal.classList.add("hidden"); });
  const walletParam = params.get("wallet");
  loadAll(false).then(() => { if (walletParam) { $("#walletInput").value = walletParam; analyzeWallet(walletParam); } });
}
document.addEventListener("DOMContentLoaded", init);
