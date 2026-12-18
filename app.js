import { CONFIG } from "./config.js";
import * as api from "./api.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const money = (n, cur = "INR") => new Intl.NumberFormat("en-IN", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);

const state = { mode: "register", email: "", user: null, trip: null, days: 3, travellers: 2, pace: "balanced", interests: new Set() };

/* safe DOM builder: AI text is never injected as HTML */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === "class" ? (el.className = v) : el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}

/* ---------------- stage control ---------------- */
const COPY = {
  auth: ["Welcome aboard.", "One account keeps your plans, favourites and photos together."],
  otp: ["One more check.", "A code sent to your email confirms it's really you."],
  account: ["You're in.", "Your details are used only to plan and save your trips."],
  prefs: ["Where to?", "The more you tell us, the better the plan fits you."],
  plan: ["Your plan is ready.", "Rain or shine, you can ask us to reroute it any time."],
};
const STEP = { auth: 1, otp: 2, account: 3, prefs: 4, plan: 4 };

function show(view) {
  const splash = view === "splash";
  $("#splash").hidden = !splash;
  $("#shell").hidden = splash;
  if (splash) return;
  $$("[data-view]").forEach((v) => { v.hidden = v.dataset.view !== view; v.classList.toggle("view", v.dataset.view === view); });
  $("#aside-title").textContent = COPY[view][0];
  $("#aside-sub").textContent = COPY[view][1];
  const cur = STEP[view];
  $$("#steps li").forEach((li) => {
    const n = +li.dataset.step;
    li.className = n < cur || (view === "plan" && n === 4) ? "done" : n === cur ? "current" : "";
    n === cur && view !== "plan" ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current");
  });
  $(`[data-view="${view}"] .view-title`)?.focus({ preventScroll: true });
  $(".panel").scrollTo({ top: 0 });
}

$$("[data-go]").forEach((b) => b.addEventListener("click", (e) => {
  e.preventDefault();
  const g = b.dataset.go;
  if (g === "splash") return show("splash");
  setMode(g); show("auth");
}));

/* ---------------- auth ---------------- */
function setMode(mode) {
  state.mode = mode;
  const reg = mode === "register";
  $("#tab-register").setAttribute("aria-selected", reg);
  $("#tab-login").setAttribute("aria-selected", !reg);
  $$(".reg-only").forEach((el) => (el.hidden = !reg));
  $("#auth-title").textContent = reg ? "Create your account" : "Welcome back";
  $("#auth-submit").textContent = reg ? "Create account" : "Sign in";
  $("#f-pass").autocomplete = reg ? "new-password" : "current-password";
  $("#auth-msg").textContent = "";
}
$("#tab-register").onclick = () => setMode("register");
$("#tab-login").onclick = () => setMode("login");

$("#pw-toggle").onclick = (e) => {
  const inp = $("#f-pass"), show = inp.type === "password";
  inp.type = show ? "text" : "password";
  e.target.textContent = show ? "Hide" : "Show";
  e.target.setAttribute("aria-pressed", show);
  e.target.setAttribute("aria-label", show ? "Hide password" : "Show password");
};

$("#f-pass").addEventListener("input", (e) => {
  const v = e.target.value;
  const score = (v.length >= 8) + (v.length >= 12) + (/[a-z]/.test(v) && /[A-Z]/.test(v)) + /\d/.test(v) + /[^A-Za-z0-9]/.test(v);
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong", "Very strong"];
  const colors = ["#b3402e", "#b3402e", "#d4a02e", "#2d7a6a", "#1f7a55", "#1f7a55"];
  $("#meter-fill").style.width = (v ? Math.max(score, 1) * 20 : 0) + "%";
  $("#meter-fill").style.background = colors[score];
  $("#meter-label").textContent = v ? labels[score] : "Use 8+ characters with letters and numbers.";
});

function busy(btn, on, text) { btn.disabled = on; if (text) btn.dataset.t ??= btn.textContent, btn.textContent = on ? text : btn.dataset.t; if (!on) delete btn.dataset.t; }

$("#view-auth").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("#auth-msg"), btn = $("#auth-submit");
  const name = $("#f-name").value.trim(), email = $("#f-email").value.trim().toLowerCase(), password = $("#f-pass").value;
  msg.textContent = "";
  if (state.mode === "register" && !name) return (msg.textContent = "Enter your full name.", $("#f-name").focus());
  if (!/^\S+@\S+\.\S+$/.test(email)) return (msg.textContent = "Enter a valid email address.", $("#f-email").focus());
  if (password.length < 8) return (msg.textContent = "Password needs at least 8 characters.", $("#f-pass").focus());
  if (state.mode === "register" && !$("#f-privacy").checked) return (msg.textContent = "Please agree to the data privacy terms to continue.");
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = state.mode === "register" ? "Creating account…" : "Signing in…";
  try {
    state.mode === "register" ? await api.register({ name, email, password }) : await api.login({ email, password });
    const r = await api.requestOtp();
    state.email = email;
    $("#otp-email").textContent = email;
    show("otp"); resetOtp(); startTimer();
    if (r.dev_otp) $("#otp-msg").textContent = `Dev code: ${r.dev_otp}`, $("#otp-msg").className = "msg ok";
    if (CONFIG.DEMO) $("#otp-msg").textContent = "Demo mode: use 123456", $("#otp-msg").className = "msg ok";
  } catch (err) { msg.textContent = err.message; }
  finally { btn.disabled = false; btn.textContent = label; }
});

/* ---------------- OTP ---------------- */
const boxes = $$("#otp input");
const code = () => boxes.map((b) => b.value).join("");
function resetOtp() { boxes.forEach((b) => (b.value = "")); boxes[0].focus(); $("#otp-submit").disabled = false; }
boxes.forEach((b, i) => {
  b.addEventListener("input", () => {
    b.value = b.value.replace(/\D/g, "").slice(-1);
    $("#otp-msg").textContent = ""; $("#otp-msg").className = "msg";
    if (b.value && i < 5) boxes[i + 1].focus();
    if (code().length === 6) submitOtp();
  });
  b.addEventListener("keydown", (e) => { if (e.key === "Backspace" && !b.value && i > 0) boxes[i - 1].focus(); });
  b.addEventListener("paste", (e) => {
    const t = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!t) return;
    e.preventDefault();
    [...t].forEach((c, k) => (boxes[k].value = c));
    boxes[Math.min(t.length, 5)].focus();
    if (t.length === 6) submitOtp();
  });
});
async function submitOtp() {
  const c = code(), msg = $("#otp-msg"), btn = $("#otp-submit");
  if (c.length < 6) return (msg.className = "msg", msg.textContent = "Enter all 6 digits.");
  btn.disabled = true; msg.textContent = "";
  try {
    await api.verifyOtp(c);
    state.user = await api.me();
    fillAccount(); show("account");
  } catch (err) { msg.className = "msg"; msg.textContent = err.message; boxes.forEach((b) => (b.value = "")); boxes[0].focus(); }
  finally { btn.disabled = false; }
}
$("#otp-submit").onclick = submitOtp;

let timer;
function startTimer() {
  let s = 30; const btn = $("#otp-resend"), out = $("#otp-timer");
  btn.disabled = true; clearInterval(timer);
  timer = setInterval(() => { out.textContent = `(${--s}s)`; if (s <= 0) { clearInterval(timer); btn.disabled = false; out.textContent = ""; } }, 1000);
  out.textContent = `(${s}s)`;
}
$("#otp-resend").onclick = async () => {
  try { await api.requestOtp(); $("#otp-msg").className = "msg ok"; $("#otp-msg").textContent = "New code sent."; resetOtp(); startTimer(); }
  catch (err) { $("#otp-msg").className = "msg"; $("#otp-msg").textContent = err.message; }
};
$("#otp-back").onclick = () => { clearInterval(timer); setMode("login"); show("auth"); };

/* ---------------- account ---------------- */
function fillAccount() {
  const u = state.user || {};
  $("#acct-name").textContent = u.name || "Traveller";
  $("#acct-mail").textContent = u.email || state.email;
  $("#acct-avatar").textContent = (u.name || state.email || "Y")[0].toUpperCase();
}
$("#acct-continue").onclick = () => show("prefs");
$("#acct-logout").onclick = async () => { await api.logout(); state.user = null; $("#f-pass").value = ""; setMode("login"); show("auth"); };

/* ---------------- preferences ---------------- */
const budget = $("#p-budget");
function updateBudget() {
  const b = +budget.value;
  $("#out-budget").textContent = money(b);
  $("#budget-hint").textContent = `About ${money(Math.round(b / state.travellers / state.days))} per person per day.`;
}
budget.addEventListener("input", updateBudget);
$$("[data-step-for]").forEach((btn) => btn.addEventListener("click", () => {
  const k = btn.dataset.stepFor, max = k === "days" ? 14 : 20;
  state[k] = Math.min(max, Math.max(1, state[k] + +btn.dataset.delta));
  $(k === "days" ? "#out-days" : "#out-trav").textContent = state[k];
  updateBudget();
}));
$$("#interests button").forEach((b) => b.addEventListener("click", () => {
  const on = b.getAttribute("aria-pressed") !== "true";
  b.setAttribute("aria-pressed", on);
  on ? state.interests.add(b.textContent) : state.interests.delete(b.textContent);
}));
$$("#pace button").forEach((b) => b.addEventListener("click", () => {
  $$("#pace button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  state.pace = b.dataset.pace;
}));
$("#p-date").min = new Date().toISOString().slice(0, 10);
updateBudget();

const LOADING = ["Reading the forecast…", "Finding places near you…", "Planning each day…", "Checking the budget…"];
$("#view-prefs").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("#prefs-msg"), dest = $("#p-dest").value.trim();
  msg.textContent = "";
  if (!dest) return (msg.textContent = "Enter a destination to start.", $("#p-dest").focus());
  if (!state.interests.size) return (msg.textContent = "Pick at least one interest so the plan fits you.");
  const payload = {
    destination: dest, days: state.days, travellers: state.travellers, budget: +budget.value, currency: "INR",
    interests: [...state.interests], pace: state.pace, start_date: $("#p-date").value || null, diet: $("#p-diet").value || null,
  };
  let i = 0; const lt = $("#loading-text"); lt.textContent = LOADING[0];
  const tick = setInterval(() => (lt.textContent = LOADING[++i % LOADING.length]), 1800);
  $("#loading").hidden = false; $("#prefs-submit").disabled = true;
  try {
    const res = await api.createTrip(payload);
    state.trip = { ...res, trip: res.trip || payload };
    renderPlan(); show("plan");
  } catch (err) { msg.textContent = err.message; }
  finally { clearInterval(tick); $("#loading").hidden = true; $("#prefs-submit").disabled = false; }
});

/* ---------------- plan ---------------- */
function renderPlan() {
  const { plan, weather = [], trip } = state.trip, cur = plan.currency || "INR";
  $("#plan-title").textContent = plan.title || `Trip to ${trip.destination}`;
  $("#plan-summary").textContent = plan.summary || "";
  const meta = $("#plan-meta"); meta.replaceChildren(
    h("span", { class: "pill" }, `${trip.days} days`), h("span", { class: "pill" }, `${trip.travellers} traveller${trip.travellers > 1 ? "s" : ""}`),
    h("span", { class: "pill" }, `Estimated ${money(plan.estimated_total_cost || 0, cur)}`));
  const bb = plan.budget_breakdown;
  const wrap = $("#plan-days"); wrap.replaceChildren();
  if (bb) {
    const colors = ["#0b2f33", "#d4a02e", "#6a8fa0", "#2d7a6a"], tot = Object.values(bb).reduce((a, b) => a + b, 0) || 1;
    const bar = h("div", { class: "budget-bar", role: "img", "aria-label": Object.entries(bb).map(([k, v]) => `${k} ${money(v, cur)}`).join(", ") });
    Object.values(bb).forEach((v, i) => { const s = h("span"); s.style.cssText = `width:${(v / tot) * 100}%;background:${colors[i]}`; bar.append(s); });
    wrap.append(bar);
  }
  (plan.days || []).forEach((d, i) => {
    const w = weather[i];
    const card = h("article", { class: "day" + (w?.unsuitable ? " warn" : "") },
      h("div", { class: "day-head" }, h("h3", {}, `Day ${d.day}: ${d.theme || ""}`)),
      w ? h("p", { class: "wx" }, `${w.summary}, ${Math.round(w.temp_min_c)}–${Math.round(w.temp_max_c)}°C, ${w.rain_probability ?? 0}% rain`,
        w.unsuitable ? h("span", { class: "badge" }, (w.reasons || ["Poor weather"]).join(", ")) : null) : null,
      d.weather_note ? h("p", { class: "wx" }, d.weather_note) : null,
      h("ul", { class: "items" }, (d.items || []).map((it) =>
        h("li", { "data-cat": it.category }, h("span", { class: "t" }, `${it.start_time}–${it.end_time}`), h("b", {}, it.title),
          h("p", {}, it.description), it.est_cost ? h("p", {}, money(it.est_cost, cur)) : null))));
    wrap.append(card);
  });
  const lists = h("div", { class: "lists" });
  [["Local food to try", plan.local_food_to_try], ["Safety tips", plan.safety_tips]].forEach(([t, arr]) => {
    if (arr?.length) lists.append(h("h4", {}, t), h("ul", {}, arr.map((x) => h("li", {}, x))));
  });
  wrap.append(lists);
  $("#plan-msg").textContent = "";
}

$("#plan-reroute").onclick = async () => {
  const btn = $("#plan-reroute"), msg = $("#plan-msg");
  btn.disabled = true; msg.className = "msg"; msg.textContent = "Checking the latest forecast…";
  try {
    const r = await api.reroute(state.trip.id, state.trip.trip, state.trip.plan);
    if (r.rescheduled) { state.trip.plan = r.plan; state.trip.weather = r.weather; renderPlan(); $("#plan-msg").className = "msg ok"; $("#plan-msg").textContent = `Updated day ${r.affected_days.join(", ")} because of ${Object.values(r.reasons || { x: ["bad weather"] }).flat().join(", ").toLowerCase()}.`; }
    else { state.trip.weather = r.weather || state.trip.weather; renderPlan(); $("#plan-msg").className = "msg ok"; $("#plan-msg").textContent = "The weather looks fine for every day. No changes needed."; }
  } catch (err) { msg.textContent = err.message; }
  finally { btn.disabled = false; }
};
$("#plan-new").onclick = () => show("prefs");

/* ---------------- boot ---------------- */
(async () => {
  try {
    const u = await api.me();
    if (u?.otp_verified) { state.user = u; fillAccount(); show("account"); return; }
  } catch {}
  show("splash");
})();
