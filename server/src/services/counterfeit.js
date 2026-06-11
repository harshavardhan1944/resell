// counterfeit.js — AI counterfeit screening service
//
// Strategy (two layers):
//   1. Rule layer  — fast, free checks that catch obvious red flags
//      (price far below brand floor, banned keywords like "first copy",
//      "AAA quality", "mirror copy", "replica", missing photos, etc.)
//   2. Vision layer — sends the listing photos + metadata to Claude
//      (Anthropic API) and asks for a structured authenticity report:
//      logo geometry, stitching, tags/labels, holograms, hardware,
//      serial/date-code format, packaging.
//
// The result is a verdict + risk score. High-risk listings are held for
// manual review instead of being auto-rejected — AI screening assists,
// humans decide. That matters legally and for seller trust.
//
// Set ANTHROPIC_API_KEY in .env to enable the vision layer.

import fs from "fs";

const BANNED_PHRASES = [
  "first copy", "1st copy", "7a quality", "aaa quality", "mirror copy",
  "replica", "master copy", "copy product", "duplicate", "inspired by original",
  "same as original", "og quality copy", "high copy", "clone"
];

// Very rough plausible-minimum resale price floors (INR) for commonly faked brands.
// In production this becomes a real pricing-intelligence table.
const BRAND_FLOORS = {
  "louis vuitton": 15000, "gucci": 10000, "chanel": 25000, "dior": 12000,
  "prada": 10000, "hermes": 40000, "rolex": 80000, "cartier": 20000,
  "nike": 1200, "adidas": 1000, "jordan": 4000, "yeezy": 8000,
  "ray-ban": 2500, "rayban": 2500, "apple": 3000, "michael kors": 4000,
  "coach": 4000, "burberry": 8000, "balenciaga": 12000
};

export function ruleScreen(listing) {
  const flags = [];
  const text = `${listing.title} ${listing.description}`.toLowerCase();

  for (const phrase of BANNED_PHRASES) {
    if (text.includes(phrase)) flags.push(`Listing text contains banned phrase: "${phrase}"`);
  }

  const brandKey = (listing.brand || "").toLowerCase().trim();
  const floor = BRAND_FLOORS[brandKey];
  if (floor && listing.price_inr < floor * 0.4) {
    flags.push(
      `Price ₹${listing.price_inr} is implausibly low for ${listing.brand} (expected resale floor ≈ ₹${floor})`
    );
  }

  const images = JSON.parse(listing.images || "[]");
  if (images.length < 2) flags.push("Fewer than 2 photos — authenticity cannot be assessed from one angle");

  return flags;
}

export async function visionScreen(listing, imagePaths) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null; // vision layer disabled — rules only

  const content = [];
  for (const p of imagePaths.slice(0, 5)) {
    try {
      const data = fs.readFileSync(p).toString("base64");
      const ext = p.toLowerCase().split(".").pop();
      const media = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
      content.push({ type: "image", source: { type: "base64", media_type: media, data } });
    } catch { /* skip unreadable file */ }
  }

  content.push({
    type: "text",
    text:
`You are an authentication analyst for a second-hand fashion marketplace in India.
Assess whether this listing is likely authentic or counterfeit.

Listing metadata:
- Title: ${listing.title}
- Brand: ${listing.brand}
- Category: ${listing.category}
- Condition: ${listing.condition}
- Asking price: ₹${listing.price_inr}${listing.original_price ? ` (original ₹${listing.original_price})` : ""}
- Description: ${listing.description || "(none)"}

Examine the photos for: logo shape/spacing/font, stitching quality and pattern,
brand tags and care labels, hardware (zips, buckles, buttons), holograms or
authenticity cards, serial / date-code format, sole patterns and box labels for
footwear, overall material quality, and consistency between photos.

Respond ONLY with JSON, no markdown fences, in this exact shape:
{
  "verdict": "authentic_likely" | "inconclusive" | "counterfeit_risk",
  "risk_score": 0.0-1.0,
  "flags": ["short reason", ...],
  "checks": [{"aspect": "logo", "observation": "...", "concern": true|false}, ...],
  "recommended_action": "approve" | "request_more_photos" | "manual_review" | "reject"
}`
  });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
      max_tokens: 1500,
      messages: [{ role: "user", content }]
    })
  });

  if (!res.ok) throw new Error(`Anthropic API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content.filter(b => b.type === "text").map(b => b.text).join("\n");
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

export async function screenListing(listing, imagePaths = []) {
  const ruleFlags = ruleScreen(listing);

  let vision = null;
  try {
    vision = await visionScreen(listing, imagePaths);
  } catch (err) {
    console.error("Vision screening failed, falling back to rules:", err.message);
  }

  const flags = [...ruleFlags, ...(vision?.flags || [])];

  // Combine: rule hits push risk up; vision provides the base score.
  let risk = vision ? vision.risk_score : 0.15;
  risk = Math.min(1, risk + ruleFlags.length * 0.3);

  let verdict;
  if (risk >= 0.6) verdict = "counterfeit_risk";
  else if (risk >= 0.3 || (!vision && ruleFlags.length > 0)) verdict = "inconclusive";
  else verdict = "authentic_likely";

  return {
    verdict,
    risk_score: Number(risk.toFixed(2)),
    flags,
    checks: vision?.checks || [],
    recommended_action:
      verdict === "counterfeit_risk" ? "manual_review"
      : verdict === "inconclusive" ? "request_more_photos"
      : "approve",
    layers: { rules: { flags: ruleFlags }, vision: vision ? "ran" : "skipped (no API key or error)" }
  };
}
