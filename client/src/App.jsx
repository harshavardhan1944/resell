import React, { useEffect, useMemo, useState } from "react";
import { api, setSession, clearSession, currentUser } from "./api.js";

/* ---------- tiny hash router ---------- */
function useRoute() {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const parts = hash.replace(/^#\//, "").split("/");
  return { page: parts[0] || "home", param: parts[1], go: h => (window.location.hash = h) };
}

const inr = n => "₹" + Number(n).toLocaleString("en-IN");
const CONDITIONS = {
  new_with_tags: "New with tags", like_new: "Like new",
  gently_used: "Gently used", well_loved: "Well loved"
};
const CATEGORIES = ["clothing", "accessories", "footwear", "beauty", "tech", "other"];

/* ---------- shared components ---------- */
function VerifyBadge({ verdict, score }) {
  if (verdict === "authentic_likely")
    return <span className="badge badge-ok"><span className="scanline" />AI-screened ✓</span>;
  if (verdict === "counterfeit_risk")
    return <span className="badge badge-risk">Held for review</span>;
  return <span className="badge badge-pending">Screening{score != null ? ` · ${Math.round(score * 100)}%` : ""}</span>;
}

function WishlistBtn({ listingId, user }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!user) return;
    api.wishlistStatus(listingId).then(r => setSaved(r.saved)).catch(() => {});
  }, [listingId, user]);
  if (!user) return null;
  const toggle = async e => {
    e.stopPropagation();
    const next = !saved;
    setSaved(next);
    try {
      if (next) await api.saveWishlist(listingId);
      else await api.removeWishlist(listingId);
    } catch { setSaved(!next); }
  };
  return (
    <button className={`wishlist-btn${saved ? " saved" : ""}`} onClick={toggle} title={saved ? "Remove from wishlist" : "Save to wishlist"}>
      {saved ? "♥" : "♡"}
    </button>
  );
}

function Card({ l, go, user }) {
  return (
    <article className="card" onClick={() => go(`#/listing/${l.id}`)}>
      <div className="card-img">
        {l.images?.[0] ? <img src={l.images[0]} alt={l.title} loading="lazy" /> : <div className="img-empty">No photo yet</div>}
        <VerifyBadge verdict={l.ai_verdict} />
        <WishlistBtn listingId={l.id} user={user} />
      </div>
      <div className="card-body">
        <p className="card-brand">{l.brand}</p>
        <h3>{l.title}</h3>
        {l.worn_in && <p className="worn-in">⌁ {l.worn_in}</p>}
        <div className="card-foot">
          <span className="price">{inr(l.price_inr)}</span>
          {l.original_price && <span className="orig">{inr(l.original_price)}</span>}
          <span className="handle">@{l.seller_handle}</span>
        </div>
      </div>
    </article>
  );
}

function Nav({ go, user, onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);
  return (
    <header className="nav">
      <a href="#/" className="logo" onClick={close}>peh<span>na</span></a>
      <nav className={mobileOpen ? "open" : ""}>
        <a href="#/shop" onClick={close}>Shop</a>
        <a href="#/creators" onClick={close}>Creators</a>
        {user?.role === "creator" && <a href="#/sell" onClick={close}>Sell an item</a>}
        {user?.role === "admin" && <a href="#/admin" onClick={close}>Review queue</a>}
        {user && <a href="#/wishlist" onClick={close}>Wishlist</a>}
      </nav>
      <div className="nav-right">
        {user ? (
          <>
            <a href="#/dashboard" className="nav-user" onClick={close}>@{user.handle}</a>
            <button className="btn-ghost" onClick={() => { onLogout(); close(); }}>Sign out</button>
          </>
        ) : (
          <button className="btn-primary" onClick={() => { go("#/login"); close(); }}>Sign in</button>
        )}
        <button className="burger" onClick={() => setMobileOpen(o => !o)} aria-label="Menu">
          {mobileOpen ? "✕" : "☰"}
        </button>
      </div>
    </header>
  );
}

/* ---------- image gallery ---------- */
function Gallery({ images, title }) {
  const [idx, setIdx] = useState(0);
  if (!images?.length) return <div className="img-empty big">No photos</div>;
  return (
    <div className="gallery">
      <div className="gallery-main">
        <img src={images[idx]} alt={title} />
        {images.length > 1 && (
          <>
            <button className="gallery-arrow left" onClick={() => setIdx(i => (i - 1 + images.length) % images.length)}>‹</button>
            <button className="gallery-arrow right" onClick={() => setIdx(i => (i + 1) % images.length)}>›</button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="gallery-thumbs">
          {images.map((src, i) => (
            <img key={i} src={src} alt="" className={i === idx ? "active" : ""} onClick={() => setIdx(i)} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- pages ---------- */
function Home({ go, user }) {
  const [latest, setLatest] = useState([]);
  useEffect(() => { api.listings({ sort: "new" }).then(setLatest).catch(() => {}); }, []);
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Creator resale · India</p>
        <h1>That outfit from the reel?<br />It's for sale.</h1>
        <p className="hero-sub">
          Pehna is where Indian creators resell what they wore on camera — clothes, jewellery,
          sneakers, props. Every listing is screened by AI for counterfeits before it goes live.
        </p>
        <div className="hero-actions">
          <button className="btn-primary" onClick={() => go("#/shop")}>Browse the rack</button>
          <button className="btn-ghost" onClick={() => go("#/login")}>Sell as a creator</button>
        </div>
        <div className="hero-marks">
          <span><b>⌁ Worn-in provenance</b> — every item links to the video it appeared in</span>
          <span><b>✓ AI counterfeit screening</b> — vision model checks logos, tags & stitching</span>
          <span><b>₹ Creator-direct</b> — 90% of the price goes to the creator</span>
        </div>
      </section>
      <section className="section">
        <div className="section-head"><h2>Fresh off the feed</h2><a href="#/shop">See all →</a></div>
        <div className="grid">{latest.slice(0, 8).map(l => <Card key={l.id} l={l} go={go} user={user} />)}</div>
        {latest.length === 0 && <p className="empty">No live listings yet. Run <code>npm run seed</code> in the server to load demo data.</p>}
      </section>
    </>
  );
}

function Shop({ go, user }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("new");
  useEffect(() => {
    const params = { sort };
    if (q) params.q = q;
    if (category) params.category = category;
    api.listings(params).then(setItems).catch(() => {});
  }, [q, category, sort]);
  return (
    <section className="section">
      <h2>Shop the rack</h2>
      <div className="filters">
        <input placeholder="Search brand, item, creator…" value={q} onChange={e => setQ(e.target.value)} />
        <select value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="new">Newest</option>
          <option value="price_asc">Price: low → high</option>
          <option value="price_desc">Price: high → low</option>
        </select>
      </div>
      <div className="grid">{items.map(l => <Card key={l.id} l={l} go={go} user={user} />)}</div>
      {items.length === 0 && <p className="empty">Nothing matches yet — try clearing filters.</p>}
    </section>
  );
}

function ListingPage({ id, go, user }) {
  const [l, setL] = useState(null);
  const [err, setErr] = useState("");
  const [address, setAddress] = useState("");
  const [done, setDone] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.listing(id).then(setL).catch(e => setErr(e.message));
    if (user) api.wishlistStatus(id).then(r => setSaved(r.saved)).catch(() => {});
  }, [id, user]);
  if (err) return <section className="section"><p className="error">{err}</p></section>;
  if (!l) return <section className="section"><p>Loading…</p></section>;

  const buy = async () => {
    setErr("");
    try {
      await api.placeOrder({ listing_id: l.id, address });
      setDone(true);
    } catch (e) { setErr(e.message); }
  };
  const toggleWish = async () => {
    const next = !saved;
    setSaved(next);
    try {
      if (next) await api.saveWishlist(id);
      else await api.removeWishlist(id);
    } catch { setSaved(!next); }
  };

  return (
    <section className="section listing-page">
      <Gallery images={l.images} title={l.title} />
      <div className="listing-info">
        <VerifyBadge verdict={l.ai_verdict} score={l.ai_risk_score} />
        <p className="card-brand">{l.brand}</p>
        <h1>{l.title}</h1>
        <p className="price-row">
          <span className="price big">{inr(l.price_inr)}</span>
          {l.original_price && <span className="orig">{inr(l.original_price)} new</span>}
          {l.original_price && <span className="discount-badge">{Math.round((1 - l.price_inr / l.original_price) * 100)}% off</span>}
        </p>
        <dl className="specs">
          <div><dt>Condition</dt><dd>{CONDITIONS[l.condition] || l.condition}</dd></div>
          {l.size && <div><dt>Size</dt><dd>{l.size}</dd></div>}
          <div><dt>Category</dt><dd>{l.category[0].toUpperCase() + l.category.slice(1)}</dd></div>
          <div><dt>Sold by</dt><dd>
            <a href={`#/closet/${l.seller_handle}`} className="seller-link">@{l.seller_handle}</a>
            {" · "}{Number(l.seller_followers).toLocaleString("en-IN")} followers
          </dd></div>
        </dl>
        {l.worn_in && <p className="worn-in big">⌁ Screen history: {l.worn_in}</p>}
        {l.description && <p className="desc">{l.description}</p>}

        {l.status === "live" ? (
          done ? <p className="success">Order placed! The creator ships within 48 hours — track it from your dashboard.</p> :
          user ? (
            <div className="buy-box">
              <textarea placeholder="Delivery address — name, flat/house, street, city, state, PIN" value={address} onChange={e => setAddress(e.target.value)} />
              <div className="buy-actions">
                <button className="btn-primary" disabled={!address.trim()} onClick={buy}>Buy now · {inr(l.price_inr)}</button>
                <button className={`btn-ghost wish-lg${saved ? " saved" : ""}`} onClick={toggleWish}>
                  {saved ? "♥ Saved" : "♡ Wishlist"}
                </button>
              </div>
              {err && <p className="error">{err}</p>}
            </div>
          ) : (
            <div className="buy-actions">
              <button className="btn-primary" onClick={() => go("#/login")}>Sign in to buy</button>
            </div>
          )
        ) : <p className="empty">This item is {l.status === "sold" ? "sold" : "not available right now"}.</p>}

        {l.ai_flags?.length > 0 && (
          <details className="ai-flags">
            <summary>Screening notes ({l.ai_flags.length})</summary>
            <ul>{l.ai_flags.map((f, i) => <li key={i}>{f}</li>)}</ul>
          </details>
        )}
      </div>
    </section>
  );
}

function Creators({ go }) {
  const [creators, setCreators] = useState([]);
  useEffect(() => { api.creators().then(setCreators).catch(() => {}); }, []);
  return (
    <section className="section">
      <h2>Creators on Pehna</h2>
      <div className="creator-grid">
        {creators.map(c => (
          <article key={c.id} className="creator-card" onClick={() => go(`#/closet/${c.handle}`)}>
            <div className="creator-top">
              <div className="avatar">{c.name[0]}</div>
              <div>
                <h3>{c.name}</h3>
                <p className="handle">@{c.handle} · {Number(c.followers).toLocaleString("en-IN")} followers</p>
              </div>
            </div>
            <p className="bio">{c.bio}</p>
            <p className="closet-count">{c.live_listings} item{c.live_listings === 1 ? "" : "s"} in closet →</p>
          </article>
        ))}
      </div>
      {creators.length === 0 && <p className="empty">No creators yet.</p>}
    </section>
  );
}

function Closet({ handle, go, user }) {
  const [items, setItems] = useState([]);
  const [creator, setCreator] = useState(null);
  useEffect(() => {
    api.listings({ creator: handle }).then(setItems).catch(() => {});
    api.creators().then(cs => setCreator(cs.find(c => c.handle === handle) || null)).catch(() => {});
  }, [handle]);
  return (
    <section className="section">
      {creator ? (
        <div className="closet-header">
          <div className="avatar lg">{creator.name[0]}</div>
          <div>
            <h2>{creator.name}</h2>
            <p className="handle">@{creator.handle} · {Number(creator.followers).toLocaleString("en-IN")} followers</p>
            {creator.bio && <p className="bio-lg">{creator.bio}</p>}
          </div>
        </div>
      ) : <h2>@{handle}'s closet</h2>}
      <div className="grid">{items.map(l => <Card key={l.id} l={l} go={go} user={user} />)}</div>
      {items.length === 0 && <p className="empty">This closet is empty right now.</p>}
    </section>
  );
}

function Wishlist({ go, user }) {
  const [items, setItems] = useState([]);
  useEffect(() => { api.wishlist().then(setItems).catch(() => {}); }, []);
  if (!user) return <section className="section"><p className="empty"><a href="#/login">Sign in</a> to see your wishlist.</p></section>;
  return (
    <section className="section">
      <h2>Your wishlist</h2>
      <div className="grid">{items.map(l => <Card key={l.id} l={l} go={go} user={user} />)}</div>
      {items.length === 0 && <p className="empty">Nothing saved yet — tap ♡ on any listing to save it.</p>}
    </section>
  );
}

function Login({ go, onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ email: "", password: "", name: "", handle: "", role: "buyer", instagram: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = k => e => setForm({ ...form, [k]: e.target.value });
  const submit = async () => {
    setErr(""); setBusy(true);
    try {
      const res = mode === "login" ? await api.login(form) : await api.register(form);
      onAuth(res);
      go("#/");
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <section className="section auth">
      <h2>{mode === "login" ? "Welcome back" : "Join Pehna"}</h2>
      {mode === "register" && (
        <>
          <input placeholder="Full name" value={form.name} onChange={set("name")} />
          <input placeholder="Handle (lowercase, e.g. ananya.styles)" value={form.handle} onChange={set("handle")} />
          <select value={form.role} onChange={set("role")}>
            <option value="buyer">I'm here to shop</option>
            <option value="creator">I'm a creator and want to sell</option>
          </select>
          {form.role === "creator" && <input placeholder="Instagram / YouTube handle" value={form.instagram} onChange={set("instagram")} />}
        </>
      )}
      <input placeholder="Email" type="email" value={form.email} onChange={set("email")} />
      <input placeholder="Password (8+ characters)" type="password" value={form.password} onChange={set("password")} />
      {err && <p className="error">{err}</p>}
      <button className="btn-primary" disabled={busy} onClick={submit}>{busy ? "…" : mode === "login" ? "Sign in" : "Create account"}</button>
      <button className="btn-ghost" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}>
        {mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
      </button>
    </section>
  );
}

function Sell({ go }) {
  const [form, setForm] = useState({
    title: "", brand: "", category: "clothing", description: "",
    size: "", condition: "gently_used", price_inr: "", original_price: "", worn_in: ""
  });
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const set = k => e => setForm({ ...form, [k]: e.target.value });

  const onFiles = e => {
    setFiles(e.target.files);
    setPreviews([...e.target.files].map(f => URL.createObjectURL(f)));
  };

  const submit = async () => {
    setErr(""); setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => v !== "" && fd.append(k, v));
      [...files].forEach(f => fd.append("photos", f));
      const res = await api.createListing(fd);
      setResult(res);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (result) {
    const s = result.screening;
    return (
      <section className="section auth">
        <h2>{result.status === "live" ? "You're live ✓" : result.status === "flagged" ? "Held for a human check" : "Almost there"}</h2>
        <div className={`screen-result ${result.status}`}>
          <p><b>AI screening verdict:</b> {s.verdict.replaceAll("_", " ")} · risk {Math.round(s.risk_score * 100)}%</p>
          {s.flags.length > 0 && <ul>{s.flags.map((f, i) => <li key={i}>{f}</li>)}</ul>}
          <p className="hint">
            {result.status === "live" && "Your item passed screening and is now visible to buyers."}
            {result.status === "pending_verification" && "Add clearer photos of tags, logos and stitching, then re-run verification from your dashboard."}
            {result.status === "flagged" && "Our team reviews flagged items within 24 hours. Authentic items with good photos almost always clear."}
          </p>
        </div>
        <button className="btn-primary" onClick={() => go("#/dashboard")}>Go to dashboard</button>
      </section>
    );
  }

  return (
    <section className="section auth">
      <h2>List an item</h2>
      <p className="hint">Photos go through AI counterfeit screening before the listing goes live. Include the brand tag, any serial/date code, stitching and hardware close-up — it clears faster.</p>
      <input placeholder="Title (e.g. Nike Dunk Low Panda UK 9)" value={form.title} onChange={set("title")} />
      <input placeholder="Brand" value={form.brand} onChange={set("brand")} />
      <div className="row">
        <select value={form.category} onChange={set("category")}>
          {CATEGORIES.map(c => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
        </select>
        <select value={form.condition} onChange={set("condition")}>
          {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="row">
        <input placeholder="Price (₹)" type="number" min="1" value={form.price_inr} onChange={set("price_inr")} />
        <input placeholder="Original price (₹, optional)" type="number" min="1" value={form.original_price} onChange={set("original_price")} />
      </div>
      <input placeholder="Size (optional)" value={form.size} onChange={set("size")} />
      <input placeholder='Screen history (e.g. "Worn in my Diwali GRWM reel")' value={form.worn_in} onChange={set("worn_in")} />
      <textarea placeholder="Description — condition details, flaws, story" value={form.description} onChange={set("description")} />
      <label className="file-label">
        Photos (2–8 · include brand tag, logo & close-ups)
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={onFiles} />
      </label>
      {previews.length > 0 && (
        <div className="preview-strip">
          {previews.map((src, i) => <img key={i} src={src} alt={`preview ${i + 1}`} />)}
        </div>
      )}
      {err && <p className="error">{err}</p>}
      <button className="btn-primary" disabled={busy || !form.title || !form.price_inr} onClick={submit}>
        {busy ? "Screening with AI…" : "Submit for screening"}
      </button>
    </section>
  );
}

function Dashboard({ go }) {
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [earnings, setEarnings] = useState(null);
  const user = currentUser();

  useEffect(() => {
    api.myListings().then(setListings).catch(() => {});
    api.myOrders().then(setOrders).catch(() => {});
    if (user?.role === "creator" || user?.role === "admin") {
      api.myEarnings().then(setEarnings).catch(() => {});
    }
  }, []);

  const reverify = async id => {
    await api.reverify(id).catch(() => {});
    api.myListings().then(setListings);
  };

  return (
    <section className="section">
      <h2>Your dashboard</h2>

      {earnings && (
        <div className="earnings-card">
          <div>
            <p className="earnings-label">Total earned (net of 10% platform fee)</p>
            <p className="earnings-amount">{inr(earnings.total_earned)}</p>
          </div>
          <div className="earnings-meta">
            <span>{earnings.sales.filter(s => s.status !== "cancelled").length} sales</span>
            <span>{listings.filter(l => l.status === "live").length} live listings</span>
          </div>
        </div>
      )}

      <h3 className="sub">Your listings</h3>
      {listings.length === 0 ? (
        <p className="empty">No listings yet. <a href="#/sell">List your first item →</a></p>
      ) : (
        <table className="table">
          <thead><tr><th>Item</th><th>Price</th><th>Status</th><th>AI verdict</th><th /></tr></thead>
          <tbody>{listings.map(l => (
            <tr key={l.id}>
              <td><a href={`#/listing/${l.id}`}>{l.title}</a></td>
              <td>{inr(l.price_inr)}</td>
              <td><span className={`pill ${l.status}`}>{l.status.replaceAll("_", " ")}</span></td>
              <td>{l.ai_verdict ? `${l.ai_verdict.replaceAll("_", " ")} · ${Math.round(l.ai_risk_score * 100)}%` : "—"}</td>
              <td>{l.status !== "live" && l.status !== "sold" &&
                <button className="btn-ghost small" onClick={() => reverify(l.id)}>Re-run screening</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}

      <h3 className="sub">Your orders</h3>
      {orders.length === 0 ? (
        <p className="empty">No orders yet — <a href="#/shop">browse the rack</a>.</p>
      ) : (
        <table className="table">
          <thead><tr><th>Item</th><th>Paid</th><th>Status</th><th>Placed</th></tr></thead>
          <tbody>{orders.map(o => (
            <tr key={o.id}>
              <td>{o.title}</td>
              <td>{inr(o.amount_inr)}</td>
              <td><span className={`pill ${o.status}`}>{o.status}</span></td>
              <td>{new Date(o.created_at).toLocaleDateString("en-IN")}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

function Admin() {
  const [queue, setQueue] = useState([]);
  const load = () => api.reviewQueue().then(setQueue).catch(() => {});
  useEffect(load, []);
  const decide = async (id, d) => { await api.decide(id, d); load(); };
  return (
    <section className="section">
      <h2>Manual review queue</h2>
      <p className="hint">Items the AI flagged or couldn't clear. Highest risk first. AI assists — you decide.</p>
      {queue.length === 0 && <p className="empty">Queue is clear ✓</p>}
      {queue.map(l => (
        <article key={l.id} className="review-card">
          <div className="review-head">
            <div>
              <h3>{l.title} <span className="card-brand">— {l.brand}</span></h3>
              <p className="handle">@{l.seller_handle} · {inr(l.price_inr)} · risk {Math.round((l.ai_risk_score || 0) * 100)}%</p>
            </div>
            <div className="review-actions">
              <button className="btn-primary small" onClick={() => decide(l.id, "approve")}>Approve</button>
              <button className="btn-danger small" onClick={() => decide(l.id, "reject")}>Reject</button>
            </div>
          </div>
          {l.images?.length > 0 && (
            <div className="review-thumbs">
              {l.images.slice(0, 4).map((src, i) => <img key={i} src={src} alt="" />)}
            </div>
          )}
          {l.ai_flags.length > 0 && <ul className="flags">{l.ai_flags.map((f, i) => <li key={i}>{f}</li>)}</ul>}
        </article>
      ))}
    </section>
  );
}

/* ---------- app shell ---------- */
export default function App() {
  const { page, param, go } = useRoute();
  const [user, setUser] = useState(currentUser());

  const onAuth = ({ token, user }) => { setSession(token, user); setUser(user); };
  const onLogout = () => { clearSession(); setUser(null); go("#/"); };

  const body = useMemo(() => {
    switch (page) {
      case "shop": return <Shop go={go} user={user} />;
      case "listing": return <ListingPage id={param} go={go} user={user} />;
      case "creators": return <Creators go={go} />;
      case "closet": return <Closet handle={param} go={go} user={user} />;
      case "wishlist": return <Wishlist go={go} user={user} />;
      case "login": return <Login go={go} onAuth={onAuth} />;
      case "sell": return user ? <Sell go={go} /> : <Login go={go} onAuth={onAuth} />;
      case "dashboard": return user ? <Dashboard go={go} /> : <Login go={go} onAuth={onAuth} />;
      case "admin": return user?.role === "admin" ? <Admin /> : <Login go={go} onAuth={onAuth} />;
      default: return <Home go={go} user={user} />;
    }
  }, [page, param, user]);

  return (
    <>
      <Nav go={go} user={user} onLogout={onLogout} />
      <main>{body}</main>
      <footer className="footer">
        <span>pehna · pre-loved by your favourite creators</span>
        <span>Every listing is AI-screened for counterfeits. Flagged items are reviewed by humans before any decision.</span>
      </footer>
    </>
  );
}
