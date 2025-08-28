// src/utils.js
const crypto = require("crypto");

const SHORTCODE_REGEX = /^[A-Za-z0-9_-]{4,20}$/;

function isValidUrl(url) {
  try {
    // Must be http or https
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function validateShortcode(code) {
  return SHORTCODE_REGEX.test(code);
}

function generateShortcode(len = 7) {
  const alphabet =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (xf && typeof xf === "string") return xf.split(",")[0].trim();
  return req.socket?.remoteAddress || "Unknown";
}

function resolveGeo(ip) {
  // Optional: attempts geo. If geoip-lite missing, returns Unknown.
  try {
    const geoip = require("geoip-lite");
    const r = geoip.lookup(ip);
    if (!r) return { country: "Unknown", region: "Unknown", city: "Unknown" };
    return {
      country: r.country || "Unknown",
      region: Array.isArray(r.region) ? r.region[0] : r.region || "Unknown",
      city: r.city || "Unknown",
    };
  } catch {
    return { country: "Unknown", region: "Unknown", city: "Unknown" };
  }
}

function minutesToIntOrDefault(val, def = 30) {
  if (val === undefined || val === null) return def;
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) return def;
  return n;
}

module.exports = {
  isValidUrl,
  validateShortcode,
  generateShortcode,
  getClientIp,
  resolveGeo,
  minutesToIntOrDefault,
};
