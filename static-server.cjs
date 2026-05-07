const http = require("http");
const fs = require("fs/promises");
const path = require("path");

const root = process.cwd();
const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || "127.0.0.1";
const dbPath = path.join(root, "data", "app-db.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const cache = new Map();
const cacheTtlMs = 5 * 60 * 1000;

const publicSources = {
  frankfurter: {
    name: "Frankfurter",
    url: "https://api.frankfurter.dev/v2/rates?base=USD&quotes=IDR,EUR",
    docs: "https://frankfurter.dev/",
  },
  bmkg: {
    name: "BMKG Data Terbuka",
    url: "https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json",
    docs: "https://data.bmkg.go.id/gempabumi/",
  },
  worldBank: {
    name: "World Bank Indicators API",
    url: "https://api.worldbank.org/v2/country/IDN/indicator/SE.XPD.TOTL.GD.ZS?format=json&per_page=8",
    docs: "https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation",
  },
};

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${host}:${port}`);

    if (requestUrl.pathname.startsWith("/api/")) {
      await handleApi(request, response, requestUrl);
      return;
    }

    await serveStatic(requestUrl.pathname, response);
  } catch (error) {
    sendJson(response, 500, {
      error: "Internal server error",
      detail: process.env.NODE_ENV === "production" ? undefined : error.message,
    });
  }
});

server.listen(port, host, () => {
  console.log(`Static server running at http://${host}:${port}`);
});

async function handleApi(request, response, requestUrl) {
  if (request.method === "OPTIONS") {
    sendJson(response, 204, null);
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/health") {
    const dashboard = await getDashboardData();
    sendJson(response, 200, {
      ok: true,
      serverTime: new Date().toISOString(),
      sources: dashboard.sources,
    });
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/dashboard") {
    sendJson(response, 200, await getDashboardData());
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/chat") {
    const body = await readJsonBody(request, 10_000);
    const dashboard = await getDashboardData();
    const reply = makeAgentReply(body, dashboard);
    await appendDb("chatMessages", {
      at: new Date().toISOString(),
      industryId: body.industryId,
      agentId: body.agentId,
      userText: body.text,
      reply,
    });
    sendJson(response, 200, { reply, contextUpdatedAt: dashboard.updatedAt });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/feedback") {
    const body = await readJsonBody(request, 5_000);
    await appendDb("feedback", {
      at: new Date().toISOString(),
      key: body.key,
      index: body.index,
      rating: body.rating,
    });
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { error: "API route not found" });
}

async function getDashboardData() {
  const [rates, quake, education, db] = await Promise.all([
    cached("frankfurter", () => fetchRates()),
    cached("bmkg", () => fetchLatestEarthquake()),
    cached("worldBank", () => fetchEducationIndicator()),
    readDb(),
  ]);

  const sourceResults = [rates, quake, education];
  const onlineCount = sourceResults.filter((item) => item.ok).length;

  return {
    updatedAt: new Date().toISOString(),
    sources: [
      sourceStatus(publicSources.frankfurter, rates),
      sourceStatus(publicSources.bmkg, quake),
      sourceStatus(publicSources.worldBank, education),
      {
        name: "Local JSON Store",
        ok: true,
        docs: "data/app-db.json",
        detail: `${db.chatMessages.length} chat tersimpan`,
      },
    ],
    metrics: [
      {
        title: "Kurs USD/IDR",
        value: rates.ok && rates.data.idr ? formatCurrencyRate(rates.data.idr) : "Tidak tersedia",
        change: rates.ok ? rates.data.date : "Offline",
        icon: "bank",
        color: "blue",
      },
      {
        title: "Gempa Terbaru BMKG",
        value: quake.ok ? `M ${quake.data.magnitude}` : "Tidak tersedia",
        change: quake.ok ? quake.data.date : "Offline",
        icon: "truck",
        color: "amber",
      },
      {
        title: "Belanja Pendidikan IDN",
        value: education.ok ? `${education.data.value.toFixed(2)}% PDB` : "Tidak tersedia",
        change: education.ok ? String(education.data.year) : "Offline",
        icon: "school",
        color: "violet",
      },
      {
        title: "Sumber Data Online",
        value: `${onlineCount}/3`,
        change: "Live API",
        icon: "chart",
        color: onlineCount === 3 ? "green" : "rose",
      },
    ],
    usage: [
      { label: "Frankfurter Currency", value: rates.ok ? 100 : 0, color: "#2563eb" },
      { label: "BMKG Gempabumi", value: quake.ok ? 100 : 0, color: "#b26b00" },
      { label: "World Bank Education", value: education.ok ? 100 : 0, color: "#6d5bd0" },
      { label: "Local JSON Store", value: 100, color: "#129064" },
    ],
    systems: [
      { label: "Frankfurter API", status: rates.ok ? "Online" : "Offline", warn: !rates.ok },
      { label: "BMKG Open Data", status: quake.ok ? "Online" : "Offline", warn: !quake.ok },
      { label: "World Bank API", status: education.ok ? "Online" : "Offline", warn: !education.ok },
      { label: "Local JSON Store", status: "Online" },
    ],
    queue: buildQueue(rates, quake, education, db),
    raw: {
      rates: rates.ok ? rates.data : null,
      quake: quake.ok ? quake.data : null,
      education: education.ok ? education.data : null,
      storedChats: db.chatMessages.length,
    },
  };
}

async function fetchRates() {
  const json = await fetchJson(publicSources.frankfurter.url);
  const rows = Array.isArray(json) ? json : [];
  const rates = Object.fromEntries(rows.map((row) => [row.quote, row.rate]));
  return {
    idr: Number(rates.IDR),
    eur: Number(rates.EUR),
    date: rows[0]?.date || new Date().toISOString().slice(0, 10),
    base: rows[0]?.base || "USD",
  };
}

async function fetchLatestEarthquake() {
  const json = await fetchJson(publicSources.bmkg.url);
  const gempa = json?.Infogempa?.gempa;
  if (!gempa) throw new Error("BMKG response tidak berisi Infogempa.gempa");
  return {
    date: `${gempa.Tanggal} ${gempa.Jam}`,
    iso: gempa.DateTime,
    coordinates: gempa.Coordinates,
    magnitude: gempa.Magnitude,
    depth: gempa.Kedalaman,
    region: gempa.Wilayah,
    potential: gempa.Potensi,
    felt: gempa.Dirasakan || "",
    shakemap: gempa.Shakemap,
  };
}

async function fetchEducationIndicator() {
  const json = await fetchJson(publicSources.worldBank.url);
  const rows = Array.isArray(json) ? json[1] || [] : [];
  const latest = rows.find((row) => typeof row.value === "number");
  if (!latest) throw new Error("World Bank response tidak memiliki value terbaru");
  return {
    indicator: latest.indicator?.value || "Government expenditure on education, total (% of GDP)",
    country: latest.country?.value || "Indonesia",
    year: latest.date,
    value: latest.value,
  };
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "AI-Agent-Hub-Demo/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function cached(key, loader) {
  const now = Date.now();
  const cachedValue = cache.get(key);
  if (cachedValue && now - cachedValue.time < cacheTtlMs) {
    return cachedValue.value;
  }

  try {
    const value = { ok: true, data: await loader(), error: "" };
    cache.set(key, { time: now, value });
    return value;
  } catch (error) {
    const fallback = cachedValue?.value?.ok ? cachedValue.value : null;
    if (fallback) return { ...fallback, stale: true };
    return { ok: false, data: null, error: error.message };
  }
}

function buildQueue(rates, quake, education, db) {
  const items = [];

  if (rates.ok && rates.data.idr) {
    items.push({
      module: "Perbankan - Kurs",
      detail: `USD/IDR ${formatCurrencyRate(rates.data.idr)} berdasarkan Frankfurter (${rates.data.date}).`,
      icon: "bank",
      color: "blue",
    });
  }

  if (quake.ok) {
    items.push({
      module: "Logistik - Risiko Wilayah",
      detail: `${quake.data.region}; Magnitude ${quake.data.magnitude}, kedalaman ${quake.data.depth}.`,
      icon: "truck",
      color: "amber",
    });
  }

  if (education.ok) {
    items.push({
      module: "Pendidikan - Indikator Nasional",
      detail: `${education.data.indicator}: ${education.data.value.toFixed(2)}% PDB (${education.data.year}).`,
      icon: "school",
      color: "violet",
    });
  }

  items.push({
    module: "Backend - Local JSON Store",
    detail: `${db.chatMessages.length} chat dan ${db.feedback.length} feedback tersimpan di data/app-db.json.`,
    icon: "file",
    color: "green",
  });

  return items;
}

function makeAgentReply(body, dashboard) {
  const text = String(body.text || "").toLowerCase();
  const agentId = String(body.agentId || "");
  const raw = dashboard.raw;

  if (agentId === "cs" || agentId === "advisor" || text.includes("kurs")) {
    if (raw.rates?.idr) {
      return `Data real dari Frankfurter: kurs USD/IDR terakhir adalah **${formatCurrencyRate(raw.rates.idr)}** pada ${raw.rates.date}. Untuk saldo, mutasi, dan data nasabah, backend harus terhubung ke Core Banking internal.`;
    }
    return "Kurs publik sedang tidak tersedia. Data saldo/mutasi tetap membutuhkan integrasi Core Banking internal.";
  }

  if (agentId === "fraud") {
    return "Fraud Detection production perlu stream transaksi internal. Starter publik ini belum bisa membaca transaksi nasabah, sehingga hanya backend dan penyimpanan log yang sudah aktif.";
  }

  if (agentId === "track" || agentId === "route") {
    if (raw.quake) {
      return `Data real BMKG: ${raw.quake.region}, magnitude **${raw.quake.magnitude}**, kedalaman ${raw.quake.depth}. Informasi ini bisa menjadi sinyal risiko operasional logistik.`;
    }
    return "Data BMKG sedang tidak tersedia. Integrasi tracking/resi tetap membutuhkan API logistik internal.";
  }

  if (agentId === "tutor" || agentId === "admin") {
    if (raw.education) {
      return `Data real World Bank untuk Indonesia: ${raw.education.indicator} bernilai **${raw.education.value.toFixed(2)}% PDB** pada tahun ${raw.education.year}. Data siswa, nilai, dan LMS tetap harus berasal dari sistem sekolah/kampus.`;
    }
    return "Data World Bank sedang tidak tersedia. Data siswa dan nilai tetap membutuhkan integrasi LMS/SIA internal.";
  }

  if (agentId === "claim" || agentId === "risk") {
    return "Data klaim dan polis tidak tersedia melalui API publik yang aman. Untuk production, modul ini harus memakai Policy Administration System dan Claim Management API internal dengan autentikasi.";
  }

  return "Backend menerima pesan dan menyimpannya ke local JSON store. Hubungkan agent ini ke API domain terkait untuk respons production sepenuhnya.";
}

function sourceStatus(source, result) {
  return {
    name: source.name,
    ok: result.ok,
    docs: source.docs,
    detail: result.ok ? "Online" : result.error,
    stale: Boolean(result.stale),
  };
}

function formatCurrencyRate(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value).replace(/\u00a0/g, " ");
}

async function serveStatic(pathname, response) {
  const normalizedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(root, decodeURIComponent(normalizedPath)));

  if (!filePath.startsWith(root)) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }

  try {
    const data = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
    });
    response.end(data);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

async function readJsonBody(request, limit) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error("Request body terlalu besar");
    chunks.push(chunk);
  }

  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function readDb() {
  try {
    return normalizeDb(JSON.parse(await fs.readFile(dbPath, "utf8")));
  } catch {
    const db = normalizeDb({});
    await writeDb(db);
    return db;
  }
}

async function appendDb(collection, item) {
  const db = await readDb();
  db[collection].push(item);
  if (db[collection].length > 500) db[collection] = db[collection].slice(-500);
  await writeDb(db);
}

async function writeDb(db) {
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  await fs.writeFile(dbPath, `${JSON.stringify(normalizeDb(db), null, 2)}\n`, "utf8");
}

function normalizeDb(db) {
  return {
    chatMessages: Array.isArray(db.chatMessages) ? db.chatMessages : [],
    feedback: Array.isArray(db.feedback) ? db.feedback : [],
  };
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });

  response.end(data === null ? "" : JSON.stringify(data));
}
