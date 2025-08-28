// src/db.js
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

const DATA_DIR = path.join(__dirname, "../data");
const DB_FILE = path.join(DATA_DIR, "urls.db");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(DB_FILE);

// Schema
db.exec(`
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS urls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shortcode TEXT NOT NULL UNIQUE,
  original_url TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  validity_minutes INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS clicks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shortcode TEXT NOT NULL,
  ts TEXT NOT NULL,
  referrer TEXT,
  ip TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  FOREIGN KEY (shortcode) REFERENCES urls(shortcode) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_clicks_shortcode ON clicks(shortcode);
`);

// Prepared statements
const stmInsertUrl = db.prepare(`
  INSERT INTO urls (shortcode, original_url, created_at, expires_at, validity_minutes)
  VALUES (@shortcode, @original_url, @created_at, @expires_at, @validity_minutes)
`);
const stmGetUrl = db.prepare(`SELECT * FROM urls WHERE shortcode = ?`);
const stmInsertClick = db.prepare(`
  INSERT INTO clicks (shortcode, ts, referrer, ip, country, region, city)
  VALUES (@shortcode, @ts, @referrer, @ip, @country, @region, @city)
`);
const stmCountClicks = db.prepare(
  `SELECT COUNT(*) AS n FROM clicks WHERE shortcode = ?`
);
const stmListClicks = db.prepare(`
  SELECT ts, referrer, ip, country, region, city
  FROM clicks
  WHERE shortcode = ?
  ORDER BY id DESC
`);

function createUrl(row) {
  return stmInsertUrl.run(row);
}

function getUrl(shortcode) {
  return stmGetUrl.get(shortcode);
}

function recordClick(row) {
  return stmInsertClick.run(row);
}

function getStats(shortcode) {
  const url = stmGetUrl.get(shortcode);
  if (!url) return null;
  const count = stmCountClicks.get(shortcode).n;
  const clicks = stmListClicks.all(shortcode);
  return { url, count, clicks };
}

module.exports = {
  db,
  createUrl,
  getUrl,
  recordClick,
  getStats,
};
