// db.js — SQLite database layer (better-sqlite3, synchronous & fast)
import { DatabaseSync } from "node:sqlite";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(path.join(__dirname, "..", "pehna.db"));
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  handle        TEXT UNIQUE NOT NULL,          -- @handle shown on the storefront
  role          TEXT NOT NULL DEFAULT 'buyer', -- 'buyer' | 'creator' | 'admin'
  bio           TEXT DEFAULT '',
  avatar_url    TEXT DEFAULT '',
  instagram     TEXT DEFAULT '',
  youtube       TEXT DEFAULT '',
  followers     INTEGER DEFAULT 0,
  kyc_status    TEXT DEFAULT 'pending',        -- creators must pass KYC before selling
  created_at    TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS listings (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id       INTEGER NOT NULL REFERENCES users(id),
  title           TEXT NOT NULL,
  brand           TEXT NOT NULL,
  category        TEXT NOT NULL,               -- clothing | accessories | footwear | beauty | tech | other
  description     TEXT DEFAULT '',
  size            TEXT DEFAULT '',
  condition       TEXT NOT NULL,               -- new_with_tags | like_new | gently_used | well_loved
  price_inr       INTEGER NOT NULL,            -- store money in paise-free whole rupees for v1
  original_price  INTEGER,
  worn_in         TEXT DEFAULT '',             -- e.g. "Worn in my Diwali GRWM reel"
  images          TEXT DEFAULT '[]',           -- JSON array of image URLs/paths
  status          TEXT NOT NULL DEFAULT 'pending_verification',
                  -- pending_verification | live | flagged | rejected | sold | removed
  ai_verdict      TEXT,                        -- authentic_likely | inconclusive | counterfeit_risk
  ai_risk_score   REAL,                        -- 0.0 (safe) → 1.0 (high risk)
  ai_flags        TEXT DEFAULT '[]',           -- JSON array of reason strings
  ai_report       TEXT,                        -- full JSON report from the screening service
  created_at      TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id  INTEGER NOT NULL REFERENCES listings(id),
  buyer_id    INTEGER NOT NULL REFERENCES users(id),
  amount_inr  INTEGER NOT NULL,
  fee_inr     INTEGER NOT NULL,                -- platform commission
  status      TEXT NOT NULL DEFAULT 'placed',  -- placed | paid | shipped | delivered | cancelled | refunded
  address     TEXT NOT NULL,
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verification_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id  INTEGER NOT NULL REFERENCES listings(id),
  source      TEXT NOT NULL,                   -- 'ai' | 'manual'
  verdict     TEXT NOT NULL,
  risk_score  REAL,
  report      TEXT,
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wishlists (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  listing_id  INTEGER NOT NULL REFERENCES listings(id),
  created_at  TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_wishlists_user ON wishlists(user_id);
`);

export default db;
