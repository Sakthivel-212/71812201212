// src/middleware/logging.js
// Simple JSONL file logger to satisfy "no console/inbuilt loggers".
// Replace with YOUR Pre-Test middleware if you already have one.

const fs = require("fs");
const path = require("path");

const LOG_DIR = path.join(__dirname, "../../data/logs");
const LOG_FILE = path.join(LOG_DIR, "app.log");

if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

function write(line) {
  fs.appendFileSync(LOG_FILE, line + "\n", { encoding: "utf8" });
}

function logEvent(event, extra = {}) {
  const entry = {
    ts: new Date().toISOString(),
    event,
    ...extra,
  };
  write(JSON.stringify(entry));
}

// Express middleware to log each request/response with duration
function loggingMiddleware(req, res, next) {
  const start = Date.now();
  const rid = Math.random().toString(36).slice(2, 10);

  // request
  logEvent("req_in", {
    rid,
    method: req.method,
    path: req.originalUrl || req.url,
    ip:
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket.remoteAddress,
    ua: req.headers["user-agent"] || "",
    referer: req.headers["referer"] || req.headers["referrer"] || "",
  });

  res.on("finish", () => {
    const durMs = Date.now() - start;
    logEvent("req_out", {
      rid,
      status: res.statusCode,
      duration_ms: durMs,
    });
  });

  next();
}

module.exports = { loggingMiddleware, logEvent };
