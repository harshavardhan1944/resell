// api.js — thin client for the Pehna API
// In production, set VITE_API_URL to your Railway/Render backend URL
// e.g. https://pehna-api.up.railway.app
const BASE = (import.meta.env.VITE_API_URL || "") + "/api";

export function getToken() { return sessionToken; }
let sessionToken = null;
let sessionUser = null;
export function setSession(token, user) { sessionToken = token; sessionUser = user; }
export function clearSession() { sessionToken = null; sessionUser = null; }
export function currentUser() { return sessionUser; }

async function request(path, { method = "GET", body, form } = {}) {
  const headers = {};
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: form ? form : body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  register: payload => request("/auth/register", { method: "POST", body: payload }),
  login: payload => request("/auth/login", { method: "POST", body: payload }),
  listings: params => request("/listings" + (params ? `?${new URLSearchParams(params)}` : "")),
  listing: id => request(`/listings/${id}`),
  createListing: form => request("/listings", { method: "POST", form }),
  reverify: id => request(`/listings/${id}/verify`, { method: "POST" }),
  creators: () => request("/creators"),
  myListings: () => request("/me/listings"),
  myEarnings: () => request("/me/earnings"),
  placeOrder: payload => request("/orders", { method: "POST", body: payload }),
  myOrders: () => request("/orders/mine"),
  reviewQueue: () => request("/admin/review-queue"),
  decide: (id, decision) => request(`/admin/listings/${id}/decision`, { method: "POST", body: { decision } }),
  wishlist: () => request("/me/wishlist"),
  wishlistStatus: id => request(`/me/wishlist/${id}/status`),
  saveWishlist: id => request(`/me/wishlist/${id}`, { method: "POST" }),
  removeWishlist: id => request(`/me/wishlist/${id}`, { method: "DELETE" })
};
