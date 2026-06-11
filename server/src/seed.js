// seed.js — demo data: run `npm run seed`
import bcrypt from "bcryptjs";
import db from "./db.js";

const hash = bcrypt.hashSync("password123", 10);

const users = [
  ["admin@pehna.in", "Pehna Admin", "pehna_admin", "admin", "", 0],
  ["ananya@example.com", "Ananya Rao", "ananya.styles", "creator", "@ananya.styles", 482000],
  ["kabir@example.com", "Kabir Mehta", "kabirfits", "creator", "@kabirfits", 213000],
  ["zoya@example.com", "Zoya Khan", "zoyaedit", "creator", "@zoyaedit", 890000],
  ["buyer@example.com", "Priya Sharma", "priya_s", "buyer", "", 0]
];
const insertUser = db.prepare(
  `INSERT OR IGNORE INTO users (email, password_hash, name, handle, role, instagram, followers, kyc_status, bio)
   VALUES (?, ?, ?, ?, ?, ?, ?, 'verified', ?)`
);
const bios = {
  "ananya.styles": "Fashion & GRWM creator from Hyderabad. Everything I sell has appeared in a reel — link in each listing.",
  "kabirfits": "Streetwear and sneakers. Sizes UK 8-9. Ships from Mumbai in 48h.",
  "zoyaedit": "Modest fashion + festive wear. Pre-loved sarees and lehengas, worn once on camera.",
  "pehna_admin": "", "priya_s": ""
};
for (const [email, name, handle, role, ig, followers] of users)
  insertUser.run(email, hash, name, handle, role, ig, followers, bios[handle] || "");

const id = h => db.prepare("SELECT id FROM users WHERE handle = ?").get(h).id;

const listings = [
  [id("ananya.styles"), "Banarasi silk saree — emerald", "Sabyasachi-inspired (handloom)", "clothing",
   "Pure Banarasi silk, worn once for my Diwali GRWM reel. Dry-cleaned. No tears, faint fold lines only.",
   "Free size", "like_new", 7400, 14500, "Diwali GRWM reel, Oct 2025",
   '["https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800"]', "live", "authentic_likely", 0.08],
  [id("kabirfits"), "Nike Dunk Low Panda UK 9", "Nike", "footwear",
   "Worn in 3 fit-check reels. Comes with original box and extra laces. Light creasing on toe box.",
   "UK 9", "gently_used", 6800, 10495, "Sneaker rotation reel, Jan 2026",
   '["https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=800"]', "live", "authentic_likely", 0.12],
  [id("zoyaedit"), "Organza dupatta with gota work", "Tilfi Banaras", "accessories",
   "Featured in my Eid lookbook. Hand-embroidered gota patti. Stored in muslin.",
   "", "like_new", 2200, 4800, "Eid lookbook, Apr 2025",
   '["https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=800"]', "live", "authentic_likely", 0.05],
  [id("kabirfits"), "Carhartt WIP Detroit jacket", "Carhartt WIP", "clothing",
   "Hamilton brown, size M. The jacket from my winter capsule video. Broken in beautifully.",
   "M", "gently_used", 9500, 17999, "Winter capsule wardrobe video",
   '["https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800"]', "live", "authentic_likely", 0.1],
  [id("ananya.styles"), "Gold-plated jhumkas", "Amrapali", "accessories",
   "Worn in two reels. Comes with original pouch and authenticity card.",
   "", "like_new", 3100, 6500, "Festive jewellery haul",
   '["https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=800"]', "live", "authentic_likely", 0.07]
];
const insertListing = db.prepare(
  `INSERT INTO listings (seller_id, title, brand, category, description, size, condition, price_inr,
    original_price, worn_in, images, status, ai_verdict, ai_risk_score)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
for (const l of listings) insertListing.run(...l);

console.log("Seeded. Logins (password for all: password123):");
console.log("  admin@pehna.in (admin) | ananya@example.com, kabir@example.com, zoya@example.com (creators) | buyer@example.com (buyer)");
