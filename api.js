import { CONFIG } from "./config.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FB = "https://www.gstatic.com/firebasejs/10.12.2";
let auth, fbAuth;

async function firebase() {
  if (auth) return auth;
  const { initializeApp } = await import(`${FB}/firebase-app.js`);
  fbAuth = await import(`${FB}/firebase-auth.js`);
  auth = fbAuth.getAuth(initializeApp(CONFIG.FIREBASE));
  await auth.authStateReady();
  return auth;
}

const FB_ERRORS = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/user-not-found": "No account found for this email.",
  "auth/wrong-password": "Email or password is incorrect.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "Can't reach the network. Check your connection.",
};

async function call(path, { method = "GET", body, token = true } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${await (await firebase()).currentUser.getIdToken()}`;
  let res;
  try {
    res = await fetch(CONFIG.API_URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Can't reach the Yathramithra server. Is the backend running?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (data.errors || []).join(", ") || "Something went wrong.");
  return data;
}

/* ---------------- DEMO MODE ---------------- */
const demo = { user: null, otp: false };
const DEMO_ACTIVITIES = [
  ["09:00", "10:30", "sightseeing", "Sunrise viewpoint", "Start early for cool air and clear views.", 200, false],
  ["11:00", "13:00", "activity", "Guided local walk", "A relaxed walk with a local guide through the main sights.", 600, false],
  ["13:15", "14:30", "food", "Lunch at a family-run kitchen", "Try the regional thali and fresh seasonal sides.", 450, true],
  ["15:30", "17:30", "sightseeing", "Heritage museum and market", "Indoor exhibits followed by a stroll through the market.", 300, true],
  ["19:00", "20:30", "food", "Dinner by the water", "Local seafood or vegetarian specials with a view.", 700, true],
];
function demoPlan(p) {
  const days = [];
  for (let d = 1; d <= p.days; d++) {
    days.push({
      day: d, theme: ["Arrive and unwind", "Into the landscape", "Culture and flavours", "Hidden corners", "Slow day"][(d - 1) % 5],
      weather_note: d === 2 ? "Heavy rain expected, indoor options preferred" : null,
      items: DEMO_ACTIVITIES.map(([s, e, c, t, desc, cost, indoor]) => ({
        start_time: s, end_time: e, category: c, title: t, place_name: `${p.destination} · ${t}`, description: desc, est_cost: cost, indoor,
      })),
    });
  }
  const total = Math.round(p.budget * 0.9);
  return {
    title: `${p.days} days in ${p.destination}`,
    summary: `A ${p.pace} plan for ${p.travellers} traveller${p.travellers > 1 ? "s" : ""}, built around ${p.interests.join(", ") || "a bit of everything"}.`,
    estimated_total_cost: total, currency: "INR", days,
    budget_breakdown: { stay: Math.round(total * 0.4), food: Math.round(total * 0.25), transport: Math.round(total * 0.2), activities: Math.round(total * 0.15) },
    local_food_to_try: ["Regional thali", "Fresh filter coffee", "Seasonal fruit"],
    safety_tips: ["Carry a copy of your ID.", "Share your plan with someone at home.", "Keep emergency number 112 handy."],
  };
}
function demoWeather(n, rerouted) {
  return Array.from({ length: n }, (_, i) => {
    const bad = i === 1 && !rerouted;
    return { date: `Day ${i + 1}`, summary: bad ? "Heavy rain" : "Partly cloudy", temp_max_c: 29, temp_min_c: 22, rain_probability: bad ? 90 : 20, unsuitable: bad, reasons: bad ? ["Heavy rain"] : [] };
  });
}

/* ---------------- Public API ---------------- */
export async function register({ name, email, password }) {
  if (CONFIG.DEMO) { await sleep(500); demo.user = { name, email }; return; }
  await call("/auth/register", { method: "POST", token: false, body: { name, email, password, accept_privacy: true } });
  await login({ email, password });
}

export async function login({ email, password }) {
  if (CONFIG.DEMO) { await sleep(500); demo.user = demo.user || { name: email.split("@")[0], email }; return; }
  try {
    await fbAuth_signIn(email, password);
  } catch (e) {
    throw new Error(FB_ERRORS[e.code] || "Couldn't sign you in. Try again.");
  }
}
async function fbAuth_signIn(email, password) {
  const a = await firebase();
  return fbAuth.signInWithEmailAndPassword(a, email, password);
}

export async function requestOtp() {
  if (CONFIG.DEMO) { await sleep(400); return { message: "Demo code is 123456" }; }
  return call("/auth/otp/request", { method: "POST" });
}
export async function verifyOtp(code) {
  if (CONFIG.DEMO) { await sleep(400); if (code !== "123456") throw new Error("Incorrect code."); demo.otp = true; return; }
  return call("/auth/otp/verify", { method: "POST", body: { otp: code } });
}
export async function me() {
  if (CONFIG.DEMO) return demo.otp ? { ...demo.user, otp_verified: true } : null;
  const a = await firebase();
  if (!a.currentUser) return null;
  try { return await call("/auth/me"); } catch { return null; }
}
export async function logout() {
  if (CONFIG.DEMO) { demo.user = null; demo.otp = false; return; }
  try { await call("/auth/logout", { method: "POST" }); } catch {}
  await fbAuth.signOut(await firebase());
}
export async function createTrip(p) {
  if (CONFIG.DEMO) { await sleep(2600); return { id: "demo", trip: p, plan: demoPlan(p), weather: demoWeather(p.days, false) }; }
  return call("/trips", { method: "POST", body: p });
}
export async function reroute(id, trip, plan) {
  if (CONFIG.DEMO) {
    await sleep(1500);
    const plan2 = structuredClone(plan);
    plan2.days[1].weather_note = "Moved outdoor stops to a drier day";
    plan2.days[1].items = plan2.days[1].items.map((i) => ({ ...i, title: i.indoor ? i.title : "Museum and craft centre", description: i.indoor ? i.description : "An indoor alternative while it rains outside.", indoor: true }));
    return { rescheduled: true, affected_days: [2], plan: plan2, weather: demoWeather(trip.days, true) };
  }
  return call(`/trips/${id}/reschedule`, { method: "POST" });
}
