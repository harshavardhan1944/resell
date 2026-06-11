// index.js — Pehna API server
import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import db from "./db.js";
import { screenListing } from "./services/counterfeit.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const PLATFORM_FEE = 0.1; // 10% commission

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

// ---------- uploads ----------
const uploadDir = path.join(__dirname, "..", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname)}`)
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) =>
    cb(null, /image\/(jpeg|png|webp)/.test(file.mimetype))
});
app.use("/uploads", express.static(uploadDir));

// ---------- auth helpers ----------
function sign(user) {
  return jwt.sign({ id: user.id, role: user.role, handle: user.handle }, JWT_SECRET, { expiresIn: "7d" });
}
function auth(required = true) {
  return (req, res, next) => {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    if (!token) {
      if (!required) return next();
      return res.status(401).json({ error: "Sign in required" });
    }
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      next();
    } catch {
      res.status(401).json({ error: "Session expired — sign in again" });
    }
  };
}
const publicUser = u => {
  const { password_hash, ...rest } = u;
  return rest;
};

// ---------- auth routes ----------
app.post("/api/auth/register", (req, res) => {
  const { email, password, name, handle, role = "buyer", instagram = "", followers = 0 } = req.body;
  if (!email || !password || !name || !handle)
    return res.status(400).json({ error: "email, password, name and handle are required" });
  if (password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (!/^[a-z0-9_.]{3,30}$/.test(handle))
    return res.status(400).json({ error: "Handle: 3-30 chars, lowercase letters, numbers, _ or ." });

  try {
    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare(
      `INSERT INTO users (email, password_hash, name, handle, role, instagram, followers)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(email.toLowerCase(), hash, name, handle, role === "creator" ? "creator" : "buyer", instagram, followers);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid);
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (e) {
    if (String(e).includes("UNIQUE")) return res.status(409).json({ error: "Email or handle already in use" });
    throw e;
  }
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get((email || "").toLowerCase());
  if (!user || !bcrypt.compareSync(password || "", user.password_hash))
    return res.status(401).json({ error: "Wrong email or password" });
  res.json({ token: sign(user), user: publicUser(user) });
});

app.get("/api/auth/me", auth(), (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json(publicUser(user));
});

// ---------- listings ----------
app.get("/api/listings", (req, res) => {
  const { category, brand, creator, q, max_price, sort = "new" } = req.query;
  let sql = `SELECT l.*, u.name AS seller_name, u.handle AS seller_handle, u.followers AS seller_followers
             FROM listings l JOIN users u ON u.id = l.seller_id
             WHERE l.status = 'live'`;
  const params = [];
  if (category) { sql += " AND l.category = ?"; params.push(category); }
  if (brand)    { sql += " AND lower(l.brand) = lower(?)"; params.push(brand); }
  if (creator)  { sql += " AND u.handle = ?"; params.push(creator); }
  if (max_price){ sql += " AND l.price_inr <= ?"; params.push(Number(max_price)); }
  if (q)        { sql += " AND (l.title LIKE ? OR l.brand LIKE ? OR l.description LIKE ?)";
                  params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  sql += sort === "price_asc" ? " ORDER BY l.price_inr ASC"
       : sort === "price_desc" ? " ORDER BY l.price_inr DESC"
       : " ORDER BY l.created_at DESC";
  const rows = db.prepare(sql).all(...params).map(r => ({ ...r, images: JSON.parse(r.images), ai_flags: JSON.parse(r.ai_flags || "[]") }));
  res.json(rows);
});

app.get("/api/listings/:id", (req, res) => {
  const r = db.prepare(
    `SELECT l.*, u.name AS seller_name, u.handle AS seller_handle, u.followers AS seller_followers, u.instagram AS seller_instagram
     FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ?`
  ).get(req.params.id);
  if (!r) return res.status(404).json({ error: "Listing not found" });
  res.json({ ...r, images: JSON.parse(r.images), ai_flags: JSON.parse(r.ai_flags || "[]") });
});

// Create listing (creators only) → runs AI counterfeit screening → auto-publish or hold
app.post("/api/listings", auth(), upload.array("photos", 8), async (req, res) => {
  const me = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  if (me.role !== "creator" && me.role !== "admin")
    return res.status(403).json({ error: "Only verified creators can sell. Apply for a creator account." });

  const { title, brand, category, description = "", size = "", condition, price_inr, original_price, worn_in = "" } = req.body;
  if (!title || !brand || !category || !condition || !price_inr)
    return res.status(400).json({ error: "title, brand, category, condition and price_inr are required" });

  const files = req.files || [];
  const images = files.map(f => `/uploads/${f.filename}`);

  const info = db.prepare(
    `INSERT INTO listings (seller_id, title, brand, category, description, size, condition, price_inr, original_price, worn_in, images)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(me.id, title, brand, category, description, size, condition,
        Number(price_inr), original_price ? Number(original_price) : null, worn_in, JSON.stringify(images));

  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(info.lastInsertRowid);

  // --- AI counterfeit screening ---
  const report = await screenListing(listing, files.map(f => f.path));
  const newStatus =
    report.verdict === "authentic_likely" ? "live"
    : report.verdict === "counterfeit_risk" ? "flagged"
    : "pending_verification";

  db.prepare(
    `UPDATE listings SET status = ?, ai_verdict = ?, ai_risk_score = ?, ai_flags = ?, ai_report = ? WHERE id = ?`
  ).run(newStatus, report.verdict, report.risk_score, JSON.stringify(report.flags), JSON.stringify(report), listing.id);
  db.prepare(
    `INSERT INTO verification_events (listing_id, source, verdict, risk_score, report) VALUES (?, 'ai', ?, ?, ?)`
  ).run(listing.id, report.verdict, report.risk_score, JSON.stringify(report));

  const saved = db.prepare("SELECT * FROM listings WHERE id = ?").get(listing.id);
  res.status(201).json({ ...saved, images: JSON.parse(saved.images), ai_flags: JSON.parse(saved.ai_flags), screening: report });
});

// Re-run screening (e.g. after API key added or more photos)
app.post("/api/listings/:id/verify", auth(), async (req, res) => {
  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (req.user.role !== "admin" && req.user.id !== listing.seller_id)
    return res.status(403).json({ error: "Not your listing" });

  const imagePaths = JSON.parse(listing.images).map(u => path.join(uploadDir, path.basename(u)));
  const report = await screenListing(listing, imagePaths);
  const newStatus =
    report.verdict === "authentic_likely" ? "live"
    : report.verdict === "counterfeit_risk" ? "flagged" : "pending_verification";
  db.prepare(`UPDATE listings SET status=?, ai_verdict=?, ai_risk_score=?, ai_flags=?, ai_report=? WHERE id=?`)
    .run(newStatus, report.verdict, report.risk_score, JSON.stringify(report.flags), JSON.stringify(report), listing.id);
  db.prepare(`INSERT INTO verification_events (listing_id, source, verdict, risk_score, report) VALUES (?, 'ai', ?, ?, ?)`)
    .run(listing.id, report.verdict, report.risk_score, JSON.stringify(report));
  res.json({ status: newStatus, screening: report });
});

// Admin: manual review queue + decision
app.get("/api/admin/review-queue", auth(), (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admins only" });
  const rows = db.prepare(
    `SELECT l.*, u.handle AS seller_handle FROM listings l JOIN users u ON u.id = l.seller_id
     WHERE l.status IN ('flagged','pending_verification') ORDER BY l.ai_risk_score DESC`
  ).all().map(r => ({ ...r, images: JSON.parse(r.images), ai_flags: JSON.parse(r.ai_flags || "[]") }));
  res.json(rows);
});

app.post("/api/admin/listings/:id/decision", auth(), (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admins only" });
  const { decision } = req.body; // 'approve' | 'reject'
  const status = decision === "approve" ? "live" : "rejected";
  db.prepare("UPDATE listings SET status = ? WHERE id = ?").run(status, req.params.id);
  db.prepare(`INSERT INTO verification_events (listing_id, source, verdict) VALUES (?, 'manual', ?)`)
    .run(req.params.id, decision);
  res.json({ ok: true, status });
});

// ---------- orders ----------
app.post("/api/orders", auth(), (req, res) => {
  const { listing_id, address } = req.body;
  if (!listing_id || !address) return res.status(400).json({ error: "listing_id and address are required" });
  const listing = db.prepare("SELECT * FROM listings WHERE id = ? AND status = 'live'").get(listing_id);
  if (!listing) return res.status(404).json({ error: "Listing not available" });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: "You can't buy your own listing" });

  const fee = Math.round(listing.price_inr * PLATFORM_FEE);
  let orderId;
  db.exec("BEGIN");
  try {
    const info = db.prepare(
      `INSERT INTO orders (listing_id, buyer_id, amount_inr, fee_inr, address) VALUES (?, ?, ?, ?, ?)`
    ).run(listing_id, req.user.id, listing.price_inr, fee, address);
    db.prepare("UPDATE listings SET status = 'sold' WHERE id = ?").run(listing_id);
    orderId = info.lastInsertRowid;
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  // Payment gateway integration point: create a Razorpay/Cashfree order here
  // and return the payment session to the client.
  res.status(201).json(db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId));
});

app.get("/api/orders/mine", auth(), (req, res) => {
  const rows = db.prepare(
    `SELECT o.*, l.title, l.brand, l.images FROM orders o JOIN listings l ON l.id = o.listing_id
     WHERE o.buyer_id = ? ORDER BY o.created_at DESC`
  ).all(req.user.id).map(r => ({ ...r, images: JSON.parse(r.images) }));
  res.json(rows);
});

// ---------- creators / storefronts ----------
app.get("/api/creators", (_req, res) => {
  const rows = db.prepare(
    `SELECT u.id, u.name, u.handle, u.bio, u.instagram, u.followers, u.avatar_url,
            COUNT(CASE WHEN l.status='live' THEN 1 END) AS live_listings
     FROM users u LEFT JOIN listings l ON l.seller_id = u.id
     WHERE u.role = 'creator' GROUP BY u.id ORDER BY u.followers DESC`
  ).all();
  res.json(rows);
});

// Seller dashboard
app.get("/api/me/listings", auth(), (req, res) => {
  const rows = db.prepare("SELECT * FROM listings WHERE seller_id = ? ORDER BY created_at DESC")
    .all(req.user.id).map(r => ({ ...r, images: JSON.parse(r.images), ai_flags: JSON.parse(r.ai_flags || "[]") }));
  res.json(rows);
});

// Seller earnings summary
app.get("/api/me/earnings", auth(), (req, res) => {
  const rows = db.prepare(
    `SELECT o.id, o.amount_inr, o.fee_inr, o.status, o.created_at, l.title, l.brand
     FROM orders o JOIN listings l ON l.id = o.listing_id
     WHERE l.seller_id = ? ORDER BY o.created_at DESC`
  ).all(req.user.id);
  const total_earned = rows.filter(r => r.status !== "cancelled" && r.status !== "refunded")
    .reduce((s, r) => s + (r.amount_inr - r.fee_inr), 0);
  res.json({ sales: rows, total_earned });
});

// ---------- wishlists ----------
app.get("/api/me/wishlist", auth(), (req, res) => {
  const rows = db.prepare(
    `SELECT l.*, u.handle AS seller_handle FROM wishlists w
     JOIN listings l ON l.id = w.listing_id
     JOIN users u ON u.id = l.seller_id
     WHERE w.user_id = ? ORDER BY w.created_at DESC`
  ).all(req.user.id).map(r => ({ ...r, images: JSON.parse(r.images), ai_flags: JSON.parse(r.ai_flags || "[]") }));
  res.json(rows);
});

app.post("/api/me/wishlist/:listingId", auth(), (req, res) => {
  try {
    db.prepare("INSERT INTO wishlists (user_id, listing_id) VALUES (?, ?)").run(req.user.id, req.params.listingId);
    res.json({ saved: true });
  } catch {
    res.json({ saved: true }); // already saved — idempotent
  }
});

app.delete("/api/me/wishlist/:listingId", auth(), (req, res) => {
  db.prepare("DELETE FROM wishlists WHERE user_id = ? AND listing_id = ?").run(req.user.id, req.params.listingId);
  res.json({ saved: false });
});

// Wishlist status for a listing
app.get("/api/me/wishlist/:listingId/status", auth(), (req, res) => {
  const row = db.prepare("SELECT 1 FROM wishlists WHERE user_id = ? AND listing_id = ?").get(req.user.id, req.params.listingId);
  res.json({ saved: !!row });
});

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "pehna-api" }));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Pehna API running on http://localhost:${PORT}`));
