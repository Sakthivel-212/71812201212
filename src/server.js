// src/server.js
const express = require("express");
const { loggingMiddleware, logEvent } = require("./middleware/logging");
const {
  isValidUrl,
  validateShortcode,
  generateShortcode,
  getClientIp,
  resolveGeo,
  minutesToIntOrDefault,
} = require("./utils");
const { createUrl, getUrl, recordClick, getStats } = require("./db");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use(loggingMiddleware);

// --- Helper: build base URL ---
function baseUrl(req) {
  const host = req.get("host");
  return `http://${host}`;
}

const PORT = Number(process.env.PORT) || 3000;

// --- POST /shorturls --- Create short URL
app.post("/shorturls", (req, res, next) => {
  try {
    const { url, validity, shortcode } = req.body || {};

    if (!url || !isValidUrl(url)) {
      return res.status(400).json({
        error: "INVALID_URL",
        message: 'Body must contain a valid "url" (http/https).',
      });
    }

    const validityMinutes = minutesToIntOrDefault(validity, 30);
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + validityMinutes * 60_000);

    let sc = shortcode;
    if (sc !== undefined) {
      if (!validateShortcode(sc)) {
        return res.status(400).json({
          error: "INVALID_SHORTCODE",
          message: "Shortcode must be 4-20 chars: A-Z, a-z, 0-9, _ or -.",
        });
      }
      try {
        createUrl({
          shortcode: sc,
          original_url: url,
          created_at: createdAt.toISOString(),
          expires_at: expiresAt.toISOString(),
          validity_minutes: validityMinutes,
        });
      } catch (e) {
        return res.status(409).json({
          error: "SHORTCODE_TAKEN",
          message: "Provided shortcode already exists.",
        });
      }
    } else {
      let attempts = 0;
      while (true) {
        attempts++;
        sc = generateShortcode(7);
        try {
          createUrl({
            shortcode: sc,
            original_url: url,
            created_at: createdAt.toISOString(),
            expires_at: expiresAt.toISOString(),
            validity_minutes: validityMinutes,
          });
          break;
        } catch (e) {
          if (attempts > 5) {
            return res.status(500).json({
              error: "GENERATION_FAILED",
              message: "Failed to generate a unique shortcode.",
            });
          }
        }
      }
    }

    const shortLink = `${baseUrl(req)}/${sc}`;

    logEvent("shorturl_created", {
      shortcode: sc,
      expires_at: expiresAt.toISOString(),
    });

    return res.status(201).json({
      shortLink,
      expiry: expiresAt.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// --- GET /shorturls/:shortcode --- stats
app.get("/shorturls/:shortcode", (req, res) => {
  const sc = req.params.shortcode;
  const stat = getStats(sc);
  if (!stat) {
    return res.status(404).json({
      error: "NOT_FOUND",
      message: "No such shortcode.",
    });
  }
  const { url, count, clicks } = stat;
  return res.json({
    shortcode: url.shortcode,
    originalUrl: url.original_url,
    createdAt: url.created_at,
    expiry: url.expires_at,
    clicksTotal: count,
    clicks: clicks.map((c) => ({
      timestamp: c.ts,
      referrer: c.referrer,
      ip: c.ip,
      country: c.country,
      region: c.region,
      city: c.city,
    })),
  });
});

// --- GET /:shortcode --- redirect
app.get("/:shortcode", (req, res) => {
  const sc = req.params.shortcode;
  if (sc === "shorturls") return res.status(404).json({ error: "NOT_FOUND" });

  const row = getUrl(sc);
  if (!row) {
    return res.status(404).json({
      error: "NOT_FOUND",
      message: "No such shortcode.",
    });
  }

  const now = Date.now();
  const exp = Date.parse(row.expires_at);
  if (isFinite(exp) && now > exp) {
    return res.status(410).json({
      error: "LINK_EXPIRED",
      message: "This short link has expired.",
    });
  }

  const ip = getClientIp(req);
  const geo = resolveGeo(ip);
  const ref = req.get("referer") || req.get("referrer") || null;

  recordClick({
    shortcode: sc,
    ts: new Date().toISOString(),
    referrer: ref,
    ip,
    country: geo.country,
    region: geo.region,
    city: geo.city,
  });

  return res.redirect(302, row.original_url);
});

// --- Global error handler
app.use((err, req, res, _next) => {
  logEvent("unhandled_error", {
    path: req.originalUrl,
    message: String(err?.message || err),
  });
  res.status(500).json({
    error: "INTERNAL_ERROR",
    message: "Unexpected error.",
  });
});

app.listen(PORT, () => {
  logEvent("server_started", { port: PORT });
});
