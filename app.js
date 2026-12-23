// This Is Nice Social Club — app screens and behavior.
// Prototype v4: ideas with "I'm in", choosing who sees an idea (everyone or
// picked people, with private saved groups), time polls, scheduled events
// (made from an idea or posted directly, and editable by whoever posted them),
// "Add to calendar" for iPhone and Google Calendar, comments, and a wall.

import { firebaseConfig, pushKey } from "./firebase-config.js";
import { ZONE, repeats, upcoming, nextDate, lastDate, isCancelled, repeatLabel, repeatRule, wallStamp } from "./functions/repeat.js";

const DEMO = !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith("PASTE");
const { createBackend } = DEMO
  ? await import("./backend-demo.js")
  : await import("./backend-firebase.js");
const api = createBackend(firebaseConfig, pushKey);
// Needs Firebase Storage (SETUP.md, step 8). Set to false to hide albums.
const PHOTOS_ON = true;

// ── App state ───────────────────────────────────────────────
const freshDraft = () => ({ title: "", details: "", when: "This month", dated: false, date: "", time: "", repeat: "none", minPeople: 3, audience: "everyone", picked: new Set() });
const S = {
  user: undefined,       // signed-in account (undefined = still checking)
  member: null,          // this person's club membership (undefined = still checking)
  members: {},           // uid → { name }
  groups: [],            // my private saved groups
  plans: [],             // everything I can see, newest first
  plansLoaded: false,
  eventFilter: "all",    // Events tab: "all" | "going" | "declined"
  past: null,            // past events, once asked for: { open, loading, items: Map, next, ideasOpen }
  album: null,           // open photo album: { planId, max, photos, loaded, stop }
  talk: null,            // open comments: { kind: "plans" | "wall", id, max, comments, loaded, replyTo, confirm, stop }
  wall: null,            // wall posts, once asked for: { max, posts, loaded, stop }
  upload: null,          // photos being added: { planId, done, total }
  tab: "ideas",
  authMode: "signin",
  authError: "",
  joinError: "",
  busy: false,
  pending: new Set(),    // plan ids with a tap in flight
  confirmDelete: null,   // plan id waiting for a second tap
  draft: freshDraft(),
  reminders: new Set(),  // plan ids I asked to be reminded about
  pushBusy: false,
  installPrompt: null,
  installTipHidden: readLocal("nice-install-tip-hidden") === "1"
};
let unwatch = [];

const $app = document.getElementById("app");
const WHEN_OPTIONS = ["This week", "This weekend", "This month", "Sometime"];
const REPEAT_OPTIONS = [["none", "Just once"], ["weekly", "Every week"], ["biweekly", "Every 2 weeks"], ["monthly", "Every month"]];
const LENGTHS = [[60, "1 hour"], [120, "2 hours"], [180, "3 hours"], [240, "4 hours"], [480, "All day-ish"]];

// ── Small helpers ───────────────────────────────────────────
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function readLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function writeLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

function timeAgo(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  const m = s / 60; if (m < 60) return `${Math.floor(m)}m ago`;
  const h = m / 60; if (h < 24) return `${Math.floor(h)}h ago`;
  const d = h / 24; if (d < 7) return `${Math.floor(d)}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const fmtWhen = (ms) => `${fmtDay(ms)} · ${fmtTime(ms)}`;

// An idea's "when" is a rough phrase ("This month"), or a date someone picked,
// saved as "2027-01-16" or "2027-01-16T19:00".
function ideaDate(when) {
  const m = /^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d))?$/.exec(when || "");
  return m && { date: m[1], time: m[2] || "", ms: new Date(`${m[1]}T${m[2] || "23:59"}`).getTime() };
}
// When an idea's time is over (the midnight after its last day). Ideas leave the
// main list then. "Sometime" lasts 60 days. Weeks end on Sunday.
function periodEnd(when, from) {
  const d = new Date(from);
  const dayAfter = (y, m, day) => new Date(y, m, day + 1).getTime();
  const picked = ideaDate(when);
  if (picked) { const x = new Date(picked.ms); return dayAfter(x.getFullYear(), x.getMonth(), x.getDate()); }
  if (when === "This week" || when === "This weekend") return dayAfter(d.getFullYear(), d.getMonth(), d.getDate() + (7 - d.getDay()) % 7);
  if (when === "This month") return dayAfter(d.getFullYear(), d.getMonth() + 1, 0);
  return dayAfter(d.getFullYear(), d.getMonth(), d.getDate() + 60);
}
const NO_END = 9000000000000000;
const ideaEnd = (p) => (p.activeUntil && p.activeUntil < NO_END ? p.activeUntil : periodEnd(p.when, p.createdAt));
// "This weekend" plus the real dates, so it's clear which weekend was meant.
function whenChip(p) {
  if (!p.when) return "";
  const last = new Date(ideaEnd(p) - 1);
  const md = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const picked = ideaDate(p.when);
  let text = p.when;
  if (picked) text = picked.time ? fmtWhen(picked.ms) : fmtDay(picked.ms);
  if (p.when === "This week") text += ` · to ${md(last)}`;
  if (p.when === "This weekend") {
    const sat = new Date(last); sat.setDate(sat.getDate() - 1);
    text += ` · ${md(sat)}–${sat.getMonth() === last.getMonth() ? last.getDate() : md(last)}`;
  }
  if (p.when === "This month") text = `This month · ${last.toLocaleDateString(undefined, { month: "short" })}`;
  return `<span class="when-chip ${ideaEnd(p) < Date.now() ? "muted" : ""}">${esc(text)}</span>`;
}

const FACE_COLORS = ["#E8613C", "#2F7A5B", "#7B5EA7", "#D08A1E", "#2F6E9E", "#B5466B", "#4C8C3A", "#8A5A44"];
function faceColor(uid) {
  let n = 0; for (const c of uid) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return FACE_COLORS[n % FACE_COLORS.length];
}
function nameOf(uid) { return uid === S.user?.uid ? "You" : (S.members[uid]?.name || "Someone"); }
function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}
function face(uid, small) {
  const n = uid === S.user?.uid ? (S.members[uid]?.name || "You") : nameOf(uid);
  return `<span class="face ${small ? "sm" : ""}" style="background:${faceColor(uid)}" title="${esc(n)}">${esc(initials(n))}</span>`;
}
function namesText(uids) {
  const names = uids.map(nameOf);
  return names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}
function meFirst(uids) {
  const me = S.user.uid;
  return uids.includes(me) ? [me, ...uids.filter((u) => u !== me)] : uids;
}
const otherMembers = () => Object.values(S.members)
  .filter((m) => m.uid !== S.user.uid)
  .sort((a, b) => a.name.localeCompare(b.name));

let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

function friendlyError(e) {
  const code = e?.code || e?.message || "";
  const map = {
    "auth/invalid-credential": "That email and password don't match. Try again or reset your password.",
    "auth/wrong-password": "That password isn't right.",
    "auth/user-not-found": "No account with that email yet. Tap “Create an account”.",
    "auth/email-already-in-use": "There's already an account with that email. Try signing in instead.",
    "auth/weak-password": "Pick a password with at least 6 characters.",
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/missing-password": "Enter your password.",
    "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in window. Try email instead.",
    "auth/operation-not-allowed": "This sign-in method isn't turned on yet (see SETUP.md, step 4).",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "permission-denied": "That didn't work. The app said you don't have permission.",
    "failed-precondition": "Firebase is still getting this ready. Try again in a few minutes.",
    "photo-limit": "You've added 50 photos in the last day, which is the limit. Try again tomorrow.",
    "photo-unreadable": "That photo couldn't be opened. Try a JPEG or PNG.",
    "storage/unauthorized": "That photo couldn't be opened or added.",
    "unavailable": "You're offline. It'll sync when you're back online."
  };
  for (const k in map) if (code.includes(k)) return map[k];
  console.error(e);
  return "Something went wrong. Please try again.";
}

// ── Calendar links ──────────────────────────────────────────
// A repeating event is one post. For the rest of the app its startAt is the next
// date (or the last one, once the series has ended); firstAt keeps the first.
function withNextDate(p) {
  if (p.status !== "scheduled" || !repeats(p)) return p;
  const series = { ...p, firstAt: p.firstAt ?? p.startAt };
  return { ...series, startAt: nextDate(series, Date.now()) ?? lastDate(series) };
}
const skips = (p, uid) => (p.skips?.[uid] || []).includes(p.startAt);
const goingNext = (p) => p.interested.filter((u) => !skips(p, u));
const started = (p) => (p.firstAt ?? p.startAt) <= Date.now();
const repeatChip = (p) => (repeats(p) ? `<div class="repeat-note">🔁 ${repeatLabel(p)}</div>` : "");
function endOf(p) { return p.startAt + (p.durationMins || 120) * 60000; }
function utcStamp(ms) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
function icsText(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c); }

function googleCalendarUrl(p) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: p.title,
    dates: `${utcStamp(p.startAt)}/${utcStamp(endOf(p))}`,
    details: `${p.details ? p.details + "\n\n" : ""}From This Is Nice Social Club`,
    location: p.location || ""
  });
  if (repeats(p)) {
    params.set("dates", `${wallStamp(p.startAt)}/${wallStamp(endOf(p))}`);
    params.set("ctz", ZONE);
    params.set("recur", `RRULE:${repeatRule(p)}`);
  }
  return `https://calendar.google.com/calendar/render?${params}`;
}
function downloadIcs(p) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//This Is Nice Social Club//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${p.id}@this-is-nice-social-club`,
    `DTSTAMP:${utcStamp(Date.now())}`,
    ...(repeats(p) ? [
      `DTSTART;TZID=${ZONE}:${wallStamp(p.startAt)}`,
      `DTEND;TZID=${ZONE}:${wallStamp(endOf(p))}`,
      `RRULE:${repeatRule(p)}`,
      ...(p.skipDates || []).filter((at) => at > p.startAt).map((at) => `EXDATE;TZID=${ZONE}:${wallStamp(at)}`)
    ] : [`DTSTART:${utcStamp(p.startAt)}`, `DTEND:${utcStamp(endOf(p))}`]),
    `SUMMARY:${icsText(p.title)}`,
    p.location ? `LOCATION:${icsText(p.location)}` : "",
    `DESCRIPTION:${icsText((p.details ? p.details + "\n\n" : "") + "From This Is Nice Social Club")}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "TRIGGER:-PT2H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"
  ].filter(Boolean).join("\r\n");
  const url = URL.createObjectURL(new Blob([lines], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${p.title.replace(/[^\w\s-]/g, "").trim().slice(0, 40) || "event"}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ── Sign-in flow ────────────────────────────────────────────
api.onUser(async (u) => {
  const uid = u ? u.uid : null;
  const prev = S.user === undefined ? undefined : (S.user ? S.user.uid : null);
  if (uid === prev) return;
  S.user = u;
  stopWatching();
  S.member = u ? undefined : null;
  render();
  if (!u) return;
  try { S.member = await api.getMembership(u.uid); } catch (e) { S.member = null; }
  if (S.member) startWatching();
  render();
  if (S.member && PREVIEW_GUIDE) openSheet("install");
});

function startWatching() {
  stopWatching();
  const uid = S.user.uid;
  unwatch.push(api.watchMembers((m) => { S.members = m; render(); drawComments(); }));
  unwatch.push(api.watchGroups(uid, (g) => { S.groups = g; render(); }));
  unwatch.push(api.watchPlans(uid, (p) => { S.plans = p.map(withNextDate); S.plansLoaded = true; render(); },
    (e) => toast(friendlyError(e))));
  if (NOTIFY_ON) unwatch.push(api.watchReminders(uid, (r) => { S.reminders = r; render(); }));
  if (S.tab === "wall") watchWall();
  refreshPush();
  openLinked();
  // Once per device: tidy up things I posted before past events were split off.
  const flag = `nice-upgraded-5-${uid}`;
  if (!readLocal(flag)) api.upgradeMyPlans(uid, ideaEnd).then(() => writeLocal(flag, "1")).catch(() => { /* next time */ });
}
function stopWatching() {
  unwatch.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
  unwatch = [];
  closeAlbum();
  if (S.talk) sheet.close();
  S.wall?.stop?.();
  S.wall = null;
  S.past = null;
  S.plans = []; S.plansLoaded = false; S.members = {}; S.groups = [];
}

// ── Notifications ───────────────────────────────────────────
const NOTIFY_ON = DEMO || !!pushKey;
const PUSH_KEY = "nice-push";   // this phone's address while notifications are on
const canPush = () => DEMO || ("Notification" in window && "PushManager" in window && "serviceWorker" in navigator);
const pushOn = () => !!readLocal(PUSH_KEY) && (DEMO || (canPush() && Notification.permission === "granted"));

// Has to start from a tap, or phones won't show the permission question.
async function turnOnPush() {
  if (!canPush()) {
    if (IOS) openSheet("install"); else toast("This browser can't show notifications. Try Chrome.");
    return false;
  }
  if (!DEMO && (await Notification.requestPermission()) !== "granted") {
    toast("Notifications are blocked for This Is Nice. You can allow them in your phone's settings.");
    return false;
  }
  S.pushBusy = true; render();
  try { writeLocal(PUSH_KEY, await api.enablePush(S.user.uid, readLocal(PUSH_KEY))); }
  catch (e) { toast(friendlyError(e)); }
  S.pushBusy = false; render();
  return pushOn();
}
async function turnOffPush() {
  const token = readLocal(PUSH_KEY);
  writeLocal(PUSH_KEY, "");
  try { if (token) await api.disablePush(S.user.uid, token); } catch (e) { /* the address stops working by itself */ }
}
// Phones change their address now and then, so check it when the app opens.
function refreshPush() {
  if (!NOTIFY_ON || !pushOn()) return;
  api.enablePush(S.user.uid, readLocal(PUSH_KEY)).then((t) => writeLocal(PUSH_KEY, t)).catch(() => { /* next time */ });
}
function pushTip() {
  if (!NOTIFY_ON || pushOn() || readLocal("nice-push-tip-hidden") === "1" || !canPush()) return "";
  return `<div class="install-tip"><span>🔔</span><p>Hear about new invites and changes to your plans.
      <button class="link-btn" style="color:var(--accent);font-weight:700" data-action="push-on" ${S.pushBusy ? "disabled" : ""}>${S.pushBusy ? "Turning on…" : "Turn on notifications"}</button></p>
    <button data-action="hide-push-tip" aria-label="Dismiss">×</button></div>`;
}

// Opening a notification lands on its idea or event ("abc"), the comments on
// one ("comments:abc"), or a wall post ("wall:abc").
let linked = new URLSearchParams(location.search).get("open");
if (linked) history.replaceState(null, "", location.pathname);
async function openLinked() {
  if (!linked || !S.member) return;
  const [, view, id] = /^(?:(comments|wall):)?(.*)$/.exec(linked);
  linked = null;
  if (view === "wall") return openWallPost(id);
  let p;
  try { p = await api.getPlan(id); } catch (e) { return toast(friendlyError(e)); }
  if (!p) return toast("That one isn't available any more.");
  p = withNextDate(p);
  closeAlbum();
  S.past ||= newPast();
  if (p.status === "idea") {
    S.tab = "ideas";
    if (ideaEnd(p) < Date.now()) { S.past.items.set(id, p); S.past.ideasOpen = true; }
  } else {
    S.tab = "events";
    S.eventFilter = (p.declined || []).includes(S.user.uid) ? "declined" : "all";
    if (p.status === "scheduled" && endOf(p) < Date.now()) { S.past.items.set(id, p); S.past.open = true; }
  }
  render();
  if (view === "comments") return openTalk("plans", id, p);
  if (p.status === "idea" && ideaEnd(p) < Date.now() && p.createdBy === S.user.uid) return openRevive(p);
  // The list may still be loading: wait briefly for the card to appear.
  for (let i = 0; i < 20; i++) {
    const card = $app.querySelector(`[data-plan="${CSS.escape(id)}"]`);
    if (card) return card.scrollIntoView({ block: "center" });
    await new Promise((r) => setTimeout(r, 150));
  }
}
navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data?.open) { linked = e.data.open; if (sheet.open) sheet.close(); openLinked(); }
});
function openRevive(p) {
  reviveDraft = { planId: p.id, title: p.title, dated: false, when: "", date: "", time: "" };
  openSheet("revive");
}

// Past events and older ideas are only fetched when someone asks for them. They
// come from one list, so keep going until something of the wanted kind turns up.
const newPast = () => ({ open: false, ideasOpen: false, loading: false, items: new Map(), next: undefined });
async function loadPast(kind) {
  const past = (S.past ||= newPast());
  if (past.loading || past.next === null) return;
  past.loading = true; render();
  try {
    let found = false;
    while (!found && past.next !== null) {
      const { plans, next } = await api.loadPastPlans(S.user.uid, past.next);
      plans.forEach((p) => past.items.set(p.id, withNextDate(p)));
      found = plans.some((p) => p.status === kind);
      past.next = next;
    }
  } catch (e) { toast(friendlyError(e)); }
  past.loading = false;
  render();
}
// Loaded ones, plus any that ended while the app was open. Newest first.
function ended(kind, end) {
  const all = new Map(S.past ? S.past.items : []);
  S.plans.forEach((p) => all.set(p.id, p));   // the live copy wins
  return [...all.values()].filter((p) => p.status === kind && end(p) < Date.now()).sort((a, b) => end(b) - end(a));
}
const pastPlans = () => ended("scheduled", endOf);
const olderIdeas = () => ended("idea", ideaEnd);
const findPlan = (id) => S.plans.find((p) => p.id === id) || S.past?.items.get(id);
function morePastButton(kind) {
  if (S.past?.loading) return `<p class="hint more">Loading…</p>`;
  return S.past?.next === null ? "" : `<button class="small-btn more" data-action="more-past" data-kind="${kind}">See more</button>`;
}

// ── Rendering ───────────────────────────────────────────────
function render() {
  if (S.user === undefined) return;
  if (!S.user) return renderSignIn();
  if (S.member === undefined) {
    $app.innerHTML = `<div class="splash"><img src="icons/icon-192.png" alt="Loading" width="72" height="72"></div>`;
    return;
  }
  if (!S.member) return renderJoin();
  renderMain();
}

function renderSignIn() {
  const create = S.authMode === "create";
  $app.innerHTML = `
    <main class="center-screen">
      <div class="panel">
        <div class="hero">
          <img src="icons/icon-192.png" alt="">
          <h1>This Is Nice<br>Social Club</h1>
          <p>Post an idea. See who's in. Make it happen.</p>
        </div>
        ${DEMO ? `<div class="demo-banner"><span>Demo mode: any email and password will work.</span></div>` : ""}
        <button class="btn secondary" data-action="google" ${S.busy ? "disabled" : ""}>Continue with Google</button>
        <div class="or">or use email</div>
        <form id="auth-form" novalidate>
          ${create ? `<label class="field"><span>Your name</span>
            <input class="input" name="name" autocomplete="name" maxlength="40" required></label>` : ""}
          <label class="field"><span>Email</span>
            <input class="input" name="email" type="email" autocomplete="email" required></label>
          <label class="field"><span>Password ${create ? "<small>(6+ characters)</small>" : ""}</span>
            <input class="input" name="password" type="password" autocomplete="${create ? "new-password" : "current-password"}" required></label>
          ${S.authError ? `<p class="error">${esc(S.authError)}</p>` : ""}
          <button class="btn" type="submit" ${S.busy ? "disabled" : ""}>${create ? "Create account" : "Sign in"}</button>
        </form>
        <p class="switch">
          ${create
            ? `Already have an account? <button data-action="mode-signin">Sign in</button>`
            : `New here? <button data-action="mode-create">Create an account</button>
               · <button data-action="forgot">Forgot password</button>`}
        </p>
      </div>
    </main>`;
}

function renderJoin() {
  const params = new URLSearchParams(location.search);
  const invite = params.get("invite") || readLocal("nice-invite") || "";
  $app.innerHTML = `
    <main class="center-screen">
      <div class="panel">
        <div class="hero">
          <img src="icons/icon-192.png" alt="">
          <h1>Welcome in</h1>
          <p>One last step: tell us your name and enter the club's invite code.</p>
        </div>
        <form id="join-form" novalidate>
          <label class="field"><span>What should friends call you?</span>
            <input class="input" name="name" maxlength="40" autocomplete="nickname" value="${esc(S.user.name)}" required></label>
          <label class="field"><span>Invite code</span>
            <input class="input" name="invite" autocapitalize="off" autocomplete="off" value="${esc(invite)}" required></label>
          ${DEMO ? `<p class="hint" style="margin-top:-6px">Demo invite code: <b>${esc(api.demoInvite)}</b></p>` : ""}
          ${S.joinError ? `<p class="error">${esc(S.joinError)}</p>` : ""}
          <button class="btn" type="submit" ${S.busy ? "disabled" : ""}>Join the club</button>
        </form>
        <p class="switch">Signed in as ${esc(S.user.email)} · <button data-action="signout">Sign out</button></p>
      </div>
    </main>`;
}

function renderMain() {
  const me = S.members[S.user.uid] || S.member;
  const pollsForMe = S.plans.filter((p) => p.status === "polling" && p.interested.includes(S.user.uid)
    && !(p.votes && p.votes[S.user.uid])).length;
  $app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <img src="icons/icon-192.png" alt="">
          <div><h1>This Is Nice</h1><small>SOCIAL CLUB</small></div>
        </div>
        <button class="menu-btn face" style="background:${faceColor(S.user.uid)}; margin:0" data-action="profile"
          aria-label="Your profile">${esc(initials(me.name || "?"))}</button>
      </header>
      ${DEMO ? `<div class="demo-banner"><span>Demo mode: data stays on this device.</span>
        <button data-action="reset-demo">Reset</button></div>` : ""}
      ${installTip() || pushTip()}
      ${S.tab === "ideas" ? ideasTab() : S.tab === "events" ? eventsTab() : S.tab === "wall" ? wallTab() : S.album ? albumView() : albumsTab()}
    </div>
    ${S.tab === "ideas" ? `<button class="fab" data-action="new-idea"><span>+</span> Post an idea</button>` : ""}
    ${S.tab === "events" ? `<button class="fab" data-action="new-event"><span>+</span> Post an event</button>` : ""}
    ${S.tab === "wall" ? `<button class="fab" data-action="new-wall-post"><span>+</span> Post on the wall</button>` : ""}
    <nav class="nav"><div class="nav-inner">
      ${navBtn("ideas", "💡", "Ideas")}
      ${navBtn("events", "📅", "Events", pollsForMe)}
      ${navBtn("wall", "💬", "Wall")}
      ${navBtn("albums", "📸", "Albums")}
    </div></nav>`;
}

function navBtn(id, ico, label, badge) {
  return `<button data-action="tab" data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ""}>
    <span class="ico">${ico}${badge ? `<b class="badge">${badge}</b>` : ""}</span>${label}</button>`;
}

function audienceLabel(p) {
  if (p.audience === "everyone") return `<span class="aud">🌍 Everyone</span>`;
  const n = p.visibleTo.length;
  return `<span class="aud" title="${esc(namesText(meFirst(p.visibleTo)))}">🔒 ${n} ${n === 1 ? "person" : "people"}</span>`;
}

// ── Ideas tab ───────────────────────────────────────────────
function ideasTab() {
  const ideas = S.plans.filter((p) => p.status === "idea" && ideaEnd(p) >= Date.now());
  const head = `<div class="section-title"><h2>Ideas</h2><span>${ideas.length ? `${ideas.length} open` : ""}</span></div>`;
  if (!S.plansLoaded) return head + `<p class="empty">Loading…</p>`;
  return head + (ideas.length ? ideas.map(ideaCard).join("") : `<div class="empty"><div class="big">🌤️</div><h2>No ideas yet</h2>
      <p>Got something you'd like to do? Post it and see who's in.</p></div>`) + olderSection();
}
function olderSection() {
  if (!S.past?.ideasOpen) return `<button class="small-btn more" data-action="show-older">See older ideas</button>`;
  const older = olderIdeas();
  return `<h3 class="subhead">Older ideas</h3>` + older.map(olderCard).join("")
    + (!older.length && !S.past.loading ? `<p class="hint">No older ideas.</p>` : "") + morePastButton("idea");
}
// An idea whose time passed without becoming an event.
function olderCard(p) {
  const mine = p.createdBy === S.user.uid;
  return `
    <article class="card past" data-plan="${esc(p.id)}">
      <div class="card-head"><h3>${esc(p.title)}</h3>${whenChip(p)}</div>
      ${p.details ? `<p class="details">${esc(p.details)}</p>` : ""}
      <div class="meta">Posted by ${mine ? "you" : esc(nameOf(p.createdBy))} · ${audienceLabel(p)}</div>
      <div style="margin-top:10px">${peopleButton(p, `${p.interested.length} in`)}</div>
      ${commentsButton(p)}
      ${mine ? `<div class="owner-row">${deleteButton(p, "Delete idea")}
        <button class="small-btn primary" data-action="revive" data-id="${esc(p.id)}">Bring it back</button></div>` : ""}
    </article>`;
}

function ideaCard(p) {
  const uid = S.user.uid;
  const count = p.interested.length;
  const isIn = p.interested.includes(uid);
  const ready = count >= p.minPeople;
  const pct = Math.min(100, Math.round((count / p.minPeople) * 100));
  const people = meFirst(p.interested);
  const mine = p.createdBy === uid;

  return `
    <article class="card ${ready ? "ready" : ""}" data-plan="${esc(p.id)}">
      <div class="card-head">
        <h3>${esc(p.title)}</h3>
        ${whenChip(p)}
      </div>
      ${repeats(p) ? `<div class="repeat-note">🔁 ${repeatLabel(p)}. Say you're in if you can come regularly.</div>` : ""}
      ${p.details ? `<p class="details">${esc(p.details)}</p>` : ""}
      <div class="meta">Posted by ${mine ? "you" : esc(nameOf(p.createdBy))} · ${timeAgo(p.createdAt)} · ${audienceLabel(p)}</div>
      <div class="progress">
        <div class="progress-label">
          ${ready
            ? `<span class="ready-note">🎉 Enough people are in!</span><span><b>${count}</b> in</span>`
            : `<span><b>${count}</b> in</span><span>${p.minPeople - count} more to make it happen</span>`}
        </div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="card-foot">
        ${peopleButton(p, namesText(people))}
        ${inButton(p, "I'm in")}
      </div>
      ${commentsButton(p)}
      ${mine
        ? `<div class="owner-row">
            ${deleteButton(p, "Delete idea")}
            <button class="small-btn ${ready ? "primary" : ""}" data-action="plan-it" data-id="${esc(p.id)}">📅 Pick a time</button>
          </div>`
        : ready ? `<p class="hint" style="margin:10px 0 0">Waiting on ${esc(nameOf(p.createdBy))} to pick a time.</p>` : ""}
    </article>`;
}

// Faces plus a short summary. Tapping it lists everyone.
function peopleButton(p, text) {
  return `<button class="faces" data-action="who" data-id="${esc(p.id)}">
    ${meFirst(goingNext(p)).slice(0, 5).map((u) => face(u)).join("")}<span class="names">${esc(text)} ›</span></button>`;
}
function inButton(p, label) {
  const isIn = p.interested.includes(S.user.uid);
  return `<button class="in-btn ${isIn ? "on" : ""}" data-action="toggle-in" data-id="${esc(p.id)}"
    aria-pressed="${isIn}" ${S.pending.has(p.id) ? "disabled" : ""}>${isIn ? "✓ " + label : label}</button>`;
}
// The two answers on polls and events. Tapping your current answer clears it.
function answerButtons(p, yesLabel) {
  const no = (p.declined || []).includes(S.user.uid);
  return `<div class="answers">${inButton(p, yesLabel)}
    <button class="in-btn no ${no ? "on" : ""}" data-action="decline" data-id="${esc(p.id)}"
      aria-pressed="${no}" ${S.pending.has(p.id) ? "disabled" : ""}>${no ? "✓ Not going" : "Not going"}</button></div>`;
}
function commentsButton(p) {
  const n = p.comments || 0;
  return `<button class="small-btn talk-btn" data-action="talk" data-id="${esc(p.id)}">💬 ${n ? `${n} ${n === 1 ? "comment" : "comments"}` : "Comment"}</button>`;
}
function notGoingText(p) { const n = (p.declined || []).length; return n ? ` · ${n} not going` : ""; }
function deleteButton(p, label) {
  const confirming = S.confirmDelete === p.id;
  return `<button class="link-btn ${confirming ? "danger" : ""}" data-action="delete" data-id="${esc(p.id)}">
    ${confirming ? "Tap again to confirm" : label}</button>`;
}

// ── Events tab ──────────────────────────────────────────────
function eventsTab() {
  const now = Date.now();
  const uid = S.user.uid;
  const declined = (p) => (p.declined || []).includes(uid);
  const current = S.plans.filter((p) => p.status === "polling" || (p.status === "scheduled" && endOf(p) >= now));
  const filters = {
    all: (p) => !declined(p),                       // going, or not answered yet
    going: (p) => p.interested.includes(uid),
    declined
  };
  const shown = current.filter(filters[S.eventFilter]);
  const polls = shown.filter((p) => p.status === "polling");
  const upcoming = shown.filter((p) => p.status === "scheduled").sort((a, b) => a.startAt - b.startAt);
  let html = `<div class="section-title"><h2>Events</h2><span></span></div>`;
  if (!S.plansLoaded) return html + `<p class="empty">Loading…</p>`;
  const nDeclined = current.filter(declined).length;
  html += `<div class="chips filters">${[["all", "All"], ["going", "I'm going"], ["declined", `Not going${nDeclined ? ` (${nDeclined})` : ""}`]]
    .map(([id, label]) => `<button class="chip" data-action="filter" data-val="${id}" aria-pressed="${S.eventFilter === id}">${label}</button>`).join("")}</div>`;
  if (!shown.length) {
    html += S.eventFilter === "all"
      ? `<div class="empty"><div class="big">📅</div><h2>Nothing coming up</h2>
          <p>Already have a plan? Post it as an event. Ideas also show up here once a time is picked.</p></div>`
      : `<p class="empty">${S.eventFilter === "going" ? "You haven't said you're going to anything yet." : "Nothing here. Events you turn down stay here until they're over, in case you change your mind."}</p>`;
  }
  if (polls.length) html += `<h3 class="subhead">Picking a time</h3>` + polls.map(pollCard).join("");
  if (upcoming.length) html += `<h3 class="subhead">Coming up</h3>` + upcoming.map(eventCard).join("");
  if (S.eventFilter !== "all") return html;
  if (!S.past?.open) return html + `<button class="small-btn more" data-action="show-past">See past events</button>`;
  const past = pastPlans();
  html += `<h3 class="subhead">Past</h3>` + past.map(pastCard).join("");
  if (!past.length && !S.past.loading) html += `<p class="hint">No past events yet.</p>`;
  return html + morePastButton("scheduled");
}

function pollCard(p) {
  const uid = S.user.uid;
  const mine = p.createdBy === uid;
  const isIn = p.interested.includes(uid);
  // Only count people who are still in.
  const votes = Object.fromEntries(Object.entries(p.votes || {}).filter(([u]) => p.interested.includes(u)));
  const myVotes = votes[uid] || [];
  const voters = Object.keys(votes).filter((u) => votes[u].length);
  const best = Math.max(0, ...p.options.map((o) => Object.values(votes).filter((v) => v.includes(o.id)).length));

  const rows = p.options.map((o) => {
    const who = Object.keys(votes).filter((u) => votes[u].includes(o.id));
    const picked = myVotes.includes(o.id);
    return `<div class="opt ${who.length && who.length === best ? "top" : ""}">
      <button class="opt-main" data-action="vote" data-id="${esc(p.id)}" data-opt="${esc(o.id)}" aria-pressed="${picked}"
        ${!isIn || S.pending.has(p.id) ? "disabled" : ""}>
        <span class="check">${picked ? "✓" : ""}</span>
        <span class="opt-when"><b>${fmtDay(o.startAt)}</b><small>${fmtTime(o.startAt)}</small></span>
        <span class="opt-who">${who.slice(0, 4).map((u) => face(u, true)).join("")}<em>${who.length}</em></span>
      </button>
      ${mine ? `<button class="small-btn primary lock" data-action="lock" data-id="${esc(p.id)}" data-opt="${esc(o.id)}">Pick this</button>` : ""}
    </div>`;
  }).join("");

  return `
    <article class="card" data-plan="${esc(p.id)}">
      <div class="card-head"><h3>${esc(p.title)}</h3><span class="when-chip">Poll</span></div>
      <div class="meta">${p.location ? `📍 ${esc(p.location)} · ` : ""}${mine ? "You're" : esc(nameOf(p.createdBy)) + " is"} picking a time · ${audienceLabel(p)}</div>
      ${repeats(p) ? `<div class="repeat-note">🔁 ${repeatLabel(p)}, starting with one of these</div>` : ""}
      <p class="hint" style="margin:12px 0 8px">${isIn
        ? "Tap every time that works for you."
        : "Tap “I'm in” to vote on times."} ${voters.length} of ${p.interested.length} have voted.</p>
      <div class="opts">${rows}</div>
      <div class="card-foot">
        ${peopleButton(p, namesText(meFirst(p.interested)) + notGoingText(p))}
      </div>
      ${answerButtons(p, "I'm in")}
      ${commentsButton(p)}
      ${mine ? `<div class="owner-row">${deleteButton(p, "Cancel")}</div>` : ""}
    </article>`;
}

function eventCard(p) {
  const uid = S.user.uid;
  const going = p.interested.includes(uid);
  const mine = p.createdBy === uid;
  const d = new Date(p.startAt);
  return `
    <article class="card event" data-plan="${esc(p.id)}">
      <div class="event-top">
        <div class="date-tile"><small>${d.toLocaleDateString(undefined, { month: "short" })}</small><b>${d.getDate()}</b>
          <small>${d.toLocaleDateString(undefined, { weekday: "short" })}</small></div>
        <div class="event-info">
          <h3>${esc(p.title)}</h3>
          <div class="meta" style="margin-top:4px">🕒 ${fmtTime(p.startAt)} – ${fmtTime(endOf(p))}</div>
          ${p.location ? `<div class="meta" style="margin-top:2px">📍 ${esc(p.location)}</div>` : ""}
        </div>
      </div>
      ${repeats(p) ? `<div class="repeat-row">${repeatChip(p)}<button class="link-btn" data-action="dates" data-id="${esc(p.id)}">See all dates</button></div>` : ""}
      ${p.details ? `<p class="details">${esc(p.details)}</p>` : ""}
      <div class="card-foot">
        ${peopleButton(p, `${goingNext(p).length} going${repeats(p) ? " next time" : ""}${notGoingText(p)}`)}
      </div>
      ${answerButtons(p, "I'm going")}
      ${repeats(p) && going ? `<p class="hint skip-line">${skips(p, uid) ? `You're skipping ${fmtDay(p.startAt)}.` : `Can't make ${fmtDay(p.startAt)}?`}
        <button class="link-btn" data-action="skip-next" data-id="${esc(p.id)}">${skips(p, uid) ? "I can come after all" : "Skip just this one"}</button></p>` : ""}
      ${going ? `<div class="cal-row">
          <span>Add to calendar:</span>
          <button class="small-btn" data-action="ics" data-id="${esc(p.id)}">Apple / Outlook</button>
          <a class="small-btn" href="${esc(googleCalendarUrl(p))}" target="_blank" rel="noopener">Google Calendar</a>
          ${NOTIFY_ON && (repeats(p) || p.startAt - Date.now() > 24 * 3600 * 1000) ? `<button class="small-btn ${S.reminders.has(p.id) ? "on" : ""}" data-action="remind" data-id="${esc(p.id)}"
            aria-pressed="${S.reminders.has(p.id)}">${S.reminders.has(p.id) ? "✓ Reminder set" : "🔔 Remind me"}</button>` : ""}
        </div>` : ""}
      <div class="card-links">${commentsButton(p)}
        ${PHOTOS_ON && started(p) ? `<button class="small-btn" data-action="open-album" data-id="${esc(p.id)}">📸 Photos</button>` : ""}</div>
      <div class="owner-row">
        <span class="meta" style="margin:0">${audienceLabel(p)}</span>
        ${mine ? `<span class="owner-actions">${repeats(p)
          ? `<button class="link-btn" data-action="dates" data-id="${esc(p.id)}">Cancel…</button>` : deleteButton(p, "Cancel event")}
          <button class="small-btn" data-action="edit-event" data-id="${esc(p.id)}">✏️ Edit</button></span>` : ""}
      </div>
    </article>`;
}

function pastCard(p) {
  return `
    <article class="card past" data-plan="${esc(p.id)}">
      <div class="card-head"><h3>${esc(p.title)}</h3><span class="when-chip muted">${fmtDay(p.startAt)}</span></div>
      ${p.location ? `<div class="meta">📍 ${esc(p.location)}</div>` : ""}
      <div style="margin-top:10px">${peopleButton(p, `${p.interested.length} went`)}</div>
      <div class="card-links">${commentsButton(p)}
        ${PHOTOS_ON ? `<button class="small-btn" data-action="open-album" data-id="${esc(p.id)}">📸 Photos</button>` : ""}</div>
    </article>`;
}

// ── Wall tab ────────────────────────────────────────────────
const WALL_PAGE = 30;
function watchWall(max = WALL_PAGE) {
  S.wall?.stop?.();
  const wall = S.wall = { posts: [], loaded: false, ...S.wall, max };
  wall.stop = api.watchWall(S.user.uid, max, (posts) => {
    wall.posts = posts; wall.loaded = true; render(); drawComments();
  }, (e) => { wall.loaded = true; toast(friendlyError(e)); render(); });
}
function wallTab() {
  const head = `<div class="section-title"><h2>Wall</h2><span></span></div>`;
  const { posts = [], loaded, max } = S.wall || {};
  if (!loaded) return head + `<p class="empty">Loading…</p>`;
  if (!posts.length) {
    return head + `<div class="empty"><div class="big">💬</div><h2>Nothing here yet</h2>
      <p>Say hi, ask a question, or share something with the club.</p></div>`;
  }
  return head + posts.map(wallCard).join("")
    + (posts.length >= max ? `<button class="small-btn more" data-action="more-wall">See more</button>` : "");
}
function wallCard(w) {
  const n = w.comments || 0;
  return `
    <article class="card" data-post="${esc(w.id)}">
      ${wordsHead(w)}
      <p class="words">${esc(w.text)}</p>
      <div class="owner-row">
        <button class="small-btn talk-btn" data-action="talk-wall" data-post="${esc(w.id)}">💬 ${n ? `${n} ${n === 1 ? "reply" : "replies"}` : "Reply"}</button>
        ${w.by === S.user.uid ? `<button class="link-btn ${S.confirmDelete === w.id ? "danger" : ""}" data-action="delete-wall-post" data-post="${esc(w.id)}">
          ${S.confirmDelete === w.id ? "Tap again to delete" : "Delete"}</button>` : ""}
      </div>
    </article>`;
}
// Who wrote it and when, for wall posts and comments.
function wordsHead(c, note = "") {
  return `<div class="words-head">${face(c.by, true)}<b>${esc(nameOf(c.by))}</b><small>${note}${timeAgo(c.at)}</small></div>`;
}
async function openWallPost(id) {
  let post;
  try { post = await api.getWallPost(id); } catch (e) { return toast(friendlyError(e)); }
  if (!post) return toast("That one isn't available any more.");
  closeAlbum();
  S.tab = "wall";
  if (!S.wall) watchWall();
  render();
  openTalk("wall", id, post);
}

// ── Albums tab ──────────────────────────────────────────────
function albumsTab() {
  if (!PHOTOS_ON) {
    return `<div class="placeholder"><div class="big">📸</div><h2>Albums are coming soon</h2>
      <p>After an event, it turns into a shared photo album for everyone who was invited.</p></div>`;
  }
  const now = Date.now();
  const list = [...S.plans.filter((p) => p.status === "scheduled" && started(p) && endOf(p) >= now), ...pastPlans()];
  let html = `<div class="section-title"><h2>Albums</h2><span></span></div>`;
  if (!list.length && !S.past?.loading) {
    html += `<div class="empty"><div class="big">📸</div><h2>No albums yet</h2>
      <p>Once an event starts, it gets a shared photo album for everyone who was invited.</p></div>`;
  }
  html += list.map((p) => `
    <button class="card album-row" data-action="open-album" data-id="${esc(p.id)}">
      <span><b>${esc(p.title)}</b><small>${repeats(p) ? repeatLabel(p) : fmtDay(p.startAt)} · ${audienceLabel(p)}</small></span><span aria-hidden="true">›</span>
    </button>`).join("");
  return html + morePastButton("scheduled");
}

function openAlbum(planId) {
  closeAlbum();
  S.tab = "albums";
  S.album = { planId, max: 60, photos: [], loaded: false, stop: null };
  watchAlbum();
  render(); window.scrollTo(0, 0);
}
function watchAlbum() {
  const album = S.album;
  album.stop?.();
  album.stop = api.watchPhotos(album.planId, album.max, (photos) => {
    album.photos = photos; album.loaded = true; render();
  }, (e) => { album.loaded = true; toast(friendlyError(e)); render(); });
}
function closeAlbum() {
  S.album?.stop?.();
  S.album = null;
}
function albumView() {
  const { planId, photos, loaded, max } = S.album;
  const p = findPlan(planId);
  if (!p) return `<p class="empty">This event isn't available any more.</p>`;
  const up = S.upload;
  return `
    <button class="link-btn" data-action="close-album">‹ All albums</button>
    <div class="section-title"><h2>${esc(p.title)}</h2><span>${repeats(p) ? "" : fmtDay(p.startAt)}</span></div>
    <button class="btn" data-action="add-photos" ${up ? "disabled" : ""}>${up ? `Adding ${up.done + 1} of ${up.total}…` : "Add photos"}</button>
    <p class="hint" style="margin:8px 0 16px">${audienceLabel(p)} can see and add photos. Copies are shrunk for sharing, so keep your originals.</p>
    ${!loaded ? `<p class="empty">Loading…</p>` : photos.length
      ? `<div class="photo-grid">${photos.map((x) => `<button data-action="view-photo" data-photo="${esc(x.id)}"
          aria-label="Photo by ${esc(nameOf(x.by))}"><img src="${esc(x.thumb)}" alt=""></button>`).join("")}</div>
        ${photos.length >= max ? `<button class="small-btn more" data-action="more-photos">See more</button>` : ""}`
      : `<p class="empty">No photos yet. Add the first one!</p>`}`;
}

// Shrink a photo to phone-screen size. This also strips its location data.
async function shrinkPhoto(original) {
  const url = URL.createObjectURL(original);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) { throw Object.assign(new Error("photo-unreadable"), { code: "photo-unreadable" }); }
    const draw = (maxSide) => {
      const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    };
    const big = draw(1600), small = draw(320);
    let file, thumb;
    for (let q = 0.8; q > 0.2; q -= 0.15) {
      file = await new Promise((r) => big.toBlob(r, "image/jpeg", q));
      if (file.size < 700 * 1024) break;
    }
    for (let q = 0.65; q > 0.1; q -= 0.15) {
      thumb = small.toDataURL("image/jpeg", q);
      if (thumb.length < 38000) break;
    }
    return { file, thumb };
  } finally { URL.revokeObjectURL(url); }
}

// Kept outside the page so a redraw can't lose the picker while it's open.
const picker = document.createElement("input");
picker.type = "file"; picker.accept = "image/*"; picker.multiple = true; picker.hidden = true;
document.body.appendChild(picker);
picker.addEventListener("change", async () => {
  const files = [...picker.files];
  picker.value = "";
  if (!files.length || !S.album || S.upload) return;
  const planId = S.album.planId;
  let added = 0, problem = null;
  S.upload = { planId, done: 0, total: files.length }; render();
  for (const original of files) {
    try { await api.addPhoto(S.user.uid, planId, await shrinkPhoto(original)); added++; }
    catch (e) {
      problem = e;
      if (e.code !== "photo-unreadable") break;   // a limit or connection problem will hit the rest too
    }
    S.upload.done = Math.min(S.upload.done + 1, files.length - 1); render();
  }
  S.upload = null; render();
  if (problem) toast(`${added ? `Added ${added} of ${files.length}. ` : ""}${friendlyError(problem)}`);
  else toast(added === 1 ? "Photo added 📸" : `${added} photos added 📸`);
});

// Full-screen photo
const viewer = document.createElement("dialog");
viewer.className = "viewer";
document.body.appendChild(viewer);
async function viewPhoto(id) {
  const { planId, photos } = S.album;
  const i = photos.findIndex((x) => x.id === id);
  if (i < 0) return viewer.close();
  const x = photos[i];
  const canDelete = x.by === S.user.uid || findPlan(planId)?.createdBy === S.user.uid;
  viewer.innerHTML = `
    <div class="viewer-bar"><span>${x.by === S.user.uid ? "Added by you" : `Added by ${esc(nameOf(x.by))}`}</span>
      ${canDelete ? `<button data-view="delete" data-photo="${esc(id)}">Delete</button>` : ""}
      <button data-view="close" aria-label="Close">×</button></div>
    <img src="${esc(x.thumb)}" alt="Photo by ${esc(nameOf(x.by))}">
    <div class="viewer-nav">
      <button data-view="go" data-photo="${esc(photos[i - 1]?.id)}" ${i ? "" : "disabled"} aria-label="Previous">‹</button>
      <button data-view="go" data-photo="${esc(photos[i + 1]?.id)}" ${photos[i + 1] ? "" : "disabled"} aria-label="Next">›</button>
    </div>`;
  if (!viewer.open) viewer.showModal();
  const img = viewer.querySelector("img");
  try { img.src = x.fullUrl ||= await api.photoUrl(planId, id); } catch (e) { toast(friendlyError(e)); }
}
viewer.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-view]");
  if (!el) return;
  if (el.dataset.view === "close") return viewer.close();
  if (el.dataset.view === "go") return viewPhoto(el.dataset.photo);
  if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again to delete"; return; }
  el.disabled = true;
  try { await api.deletePhoto(S.album.planId, el.dataset.photo); viewer.close(); toast("Photo deleted"); }
  catch (ex) { viewer.close(); toast(friendlyError(ex)); }
});

// Which phone and browser, for the "add to home screen" help.
// Add ?iphone-guide to the address to see the iPhone version on any device.
const PREVIEW_GUIDE = new URLSearchParams(location.search).has("iphone-guide");
const UA = navigator.userAgent;
const IOS = PREVIEW_GUIDE || /iphone|ipad|ipod/i.test(UA) || (/macintosh/i.test(UA) && navigator.maxTouchPoints > 1);
const IOS_OTHER_BROWSER = IOS && !PREVIEW_GUIDE
  && (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\/|Instagram|FBAN|FBAV|Snapchat|Line\//.test(UA) || !/Safari\//.test(UA));
const SAFARI = PREVIEW_GUIDE ? 27 : Number((UA.match(/Version\/(\d+)/) || [])[1] || 0);
const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;

function installTip() {
  if ((isInstalled() || S.installTipHidden) && !PREVIEW_GUIDE) return "";
  const go = (action, label) => `<button class="link-btn" style="color:var(--accent);font-weight:700" data-action="${action}">${label}</button>`;
  const msg = IOS
    ? `Add <b>This Is Nice</b> to your home screen. ${go("install-guide", "Show me how")}`
    : S.installPrompt
      ? `Add <b>This Is Nice</b> to your home screen. ${go("install", "Install")}`
      : `Add <b>This Is Nice</b> to your home screen: open the browser menu <b>⋮</b>, then <b>Add to Home screen</b> or <b>Install app</b>.`;
  return `<div class="install-tip"><span>📲</span><p>${msg}</p>
    <button data-action="hide-tip" aria-label="Dismiss">×</button></div>`;
}

// ── Bottom sheets (post idea, pick a time, profile) ─────────
const sheet = document.createElement("dialog");
sheet.className = "sheet";
document.body.appendChild(sheet);
let sheetKind = null;     // "idea" | "event" | "plan" | "profile" | "who" | "talk" | "wall" | "install"
let wallDraft = "";       // for the "post on the wall" sheet
let whoPlan = null;       // for the "who's going" list
let planDraft = null;     // for the "pick a time" sheet
let reviveDraft = null;   // for the "bring it back" sheet
let eventDraft = null;    // for the "post an event" / "edit event" sheet

function sheetHead(title) {
  return `<div class="sheet-head"><h2>${title}</h2>
    <button type="button" class="x" data-sheet="close" aria-label="Close">×</button></div>`;
}

// "Who's it for?" picker, shared by the idea and event sheets.
function audienceField(d, noun) {
  const others = otherMembers();
  const picking = d.audience === "people";
  return `<div class="field"><span>Who's it for?</span>
        <div class="seg">
          <button type="button" data-sheet="audience" data-val="everyone" aria-pressed="${!picking}">🌍 Everyone</button>
          <button type="button" data-sheet="audience" data-val="people" aria-pressed="${picking}">🔒 Choose people</button>
        </div>
        ${picking ? `
          <div class="picker">
            ${S.groups.length ? `<p class="mini-label">Your groups</p>
              <div class="chips">${S.groups.map((g) => {
                const all = g.memberIds.length && g.memberIds.every((u) => d.picked.has(u));
                return `<button type="button" class="chip" data-sheet="group" data-val="${esc(g.id)}" aria-pressed="${all}">👥 ${esc(g.name)}</button>`;
              }).join("")}</div>` : ""}
            <p class="mini-label">People <small>(${d.picked.size} picked)</small></p>
            <div class="chips">${others.map((m) =>
              `<button type="button" class="chip person" data-sheet="person" data-val="${esc(m.uid)}" aria-pressed="${d.picked.has(m.uid)}">
                ${face(m.uid, true)}${esc(m.name)}</button>`).join("") || `<p class="hint">No one else has joined yet.</p>`}</div>
            ${d.picked.size ? `<div class="save-group">
              <input class="input" id="group-name" maxlength="40" placeholder="Name this list, e.g. Hiking crew">
              <button type="button" class="small-btn" data-sheet="save-group">Save as group</button></div>
              <p class="hint" style="margin:6px 0 0">Groups are private. Only you can see them.</p>` : ""}
          </div>` : `<p class="hint" style="margin:8px 0 0">Everyone in the club will see this ${noun}.</p>`}
      </div>`;
}

// Every month: on the same weekday (the usual), or on the same date.
function monthlyChoice(d) {
  const first = d.value || (d.dated && d.date ? `${d.date}T12:00` : "");
  const label = (repeat, example) => (first ? repeatLabel({ repeat, startAt: new Date(first).getTime() }) : example);
  return `<p class="mini-label" style="margin-top:12px">Repeats on</p>
        <div class="chips">${[["monthly", label("monthly", "The same weekday, like the second Friday")], ["monthlydate", label("monthlydate", "The same date, like the 15th")]]
    .map(([v, text]) => `<button type="button" class="chip" data-sheet="repeat" data-val="${v}" aria-pressed="${d.repeat === v}">${text}</button>`).join("")}</div>`;
}
// "Does it repeat?" picker, shared by the idea and event sheets.
function repeatField(d, hint) {
  return `<div class="field"><span>Does it repeat?</span>
        <div class="chips">${REPEAT_OPTIONS.map(([v, label]) =>
          `<button type="button" class="chip" data-sheet="repeat" data-val="${v}" aria-pressed="${d.repeat === v || (v === "monthly" && d.repeat === "monthlydate")}">${label}</button>`).join("")}</div>
        ${d.repeat.startsWith("monthly") ? monthlyChoice(d) : ""}
        ${d.repeat !== "none" ? `<p class="hint" style="margin:8px 0 0">${hint}</p>` : ""}</div>`;
}

// "When?" picker, shared by new ideas and ones being brought back.
function whenField(d) {
  return `<div class="field"><span>When?</span>
        <div class="chips">${WHEN_OPTIONS.map((w) =>
          `<button type="button" class="chip" data-sheet="when" data-val="${w}" aria-pressed="${!d.dated && d.when === w}">${w}</button>`).join("")}
          <button type="button" class="chip" data-sheet="dated" aria-pressed="${d.dated}">📅 A certain date</button></div>
        ${d.dated ? `<div class="date-row">
            <label><small>Date</small><input class="input" type="date" name="date" value="${esc(d.date)}"></label>
            <label><small>Time (optional)</small><input class="input" type="time" name="time" value="${esc(d.time)}"></label>
          </div>
          <p class="hint" style="margin:8px 0 0">It stays an idea until you schedule it.</p>` : ""}</div>`;
}
// The chosen "when" as it's saved, or an error message.
function readWhen(d) {
  if (d.dated && !d.date) return { error: "Pick a date, or choose a rough time instead." };
  const when = d.dated ? d.date + (d.time ? `T${d.time}` : "") : d.when;
  if (!when) return { error: "Choose a new time for it." };
  if (d.dated && ideaDate(when).ms < Date.now()) return { error: "That date is in the past." };
  return { when, activeUntil: periodEnd(when, Date.now()) };
}

// Bring back an idea whose time passed
function renderReviveSheet() {
  sheet.innerHTML = `
    <form class="sheet-body" id="revive-form" novalidate>
      ${sheetHead("Bring it back")}
      <p class="hint" style="margin:-8px 0 14px"><b>${esc(reviveDraft.title)}</b> goes back on the Ideas list with a new time. Everyone who was in stays in.</p>
      ${whenField(reviveDraft)}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Bring it back</button>
    </form>`;
}

// Post an idea
function renderIdeaSheet() {
  const d = S.draft;
  sheet.innerHTML = `
    <form class="sheet-body" id="idea-form" novalidate>
      ${sheetHead("Post an idea")}
      <label class="field"><span>What do you want to do?</span>
        <input class="input" name="title" maxlength="100" placeholder="Hike sometime this month?" value="${esc(d.title)}" required></label>
      <label class="field"><span>Details <small>(optional)</small></span>
        <textarea class="input" name="details" maxlength="1000" placeholder="Where, what to bring, any ideas…">${esc(d.details)}</textarea></label>
      ${whenField(d)}
      ${repeatField(d, `“I'm in” will mean someone can come regularly. You'll pick the first date and time later.`)}
      <div class="field"><span>How many people to make it happen? <small>(including you)</small></span>
        <div class="stepper">
          <button type="button" data-sheet="step" data-val="-1" aria-label="Fewer">−</button>
          <output>${d.minPeople}</output>
          <button type="button" data-sheet="step" data-val="1" aria-label="More">+</button>
        </div></div>
      ${audienceField(d, "idea")}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Post idea</button>
    </form>`;
}

// Post an event directly, or edit one you posted
function localInputValue(ms) {
  const d = new Date(ms), two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}
const freshEvent = () => ({ planId: null, title: "", details: "", value: "", location: "", durationMins: 120, repeat: "none", audience: "everyone", picked: new Set() });
function eventDraftFrom(p) {
  const value = localInputValue(p.startAt);
  return {
    planId: p.id, title: p.title, details: p.details || "", value, originalValue: value, startAt: p.firstAt ?? p.startAt,
    repeat: repeats(p) ? p.repeat : "none", originalRepeat: repeats(p) ? p.repeat : "none",
    location: p.location || "", durationMins: p.durationMins || 120, audience: p.audience,
    // Start from who's invited now, or who's going if it was open to everyone.
    picked: new Set((p.audience === "people" ? p.visibleTo : p.interested).filter((u) => u !== S.user.uid && S.members[u]))
  };
}
// People who said they're going but wouldn't be invited any more after this edit.
function droppedBy(d, p) {
  if (!p || d.audience === "everyone") return [];
  return p.interested.filter((u) => u !== S.user.uid && !d.picked.has(u));
}
function seriesHint(d) {
  const label = d.value ? repeatLabel({ repeat: d.repeat, startAt: new Date(d.value).getTime() }) : "";
  return d.planId ? `${label ? `${label}. ` : ""}Changes apply to every date from here on.`
    : `${label ? `${label}, starting then. ` : ""}People answer once for the whole series and can skip single dates.`;
}
function renderEventSheet() {
  const d = eventDraft;
  const editing = !!d.planId;
  const p = editing ? S.plans.find((x) => x.id === d.planId) : null;
  if (editing && !p) return sheet.close();
  const dropped = droppedBy(d, p);
  sheet.innerHTML = `
    <form class="sheet-body" id="event-form" novalidate>
      ${sheetHead(editing ? "Edit event" : "Post an event")}
      <label class="field"><span>What's happening?</span>
        <input class="input" name="title" maxlength="100" placeholder="Dinner at our place" value="${esc(d.title)}" required></label>
      <label class="field"><span>When?</span>
        <input class="input" type="datetime-local" name="start" value="${esc(d.value)}" required></label>
      ${editing ? `<p class="hint" style="margin:-8px 0 14px">If you change the time, anyone who already added this to their calendar will need to add it again.</p>` : ""}
      ${repeatField(d, seriesHint(d))}
      <label class="field"><span>About how long?</span>
        <select class="input" name="duration">${LENGTHS.map(([v, l]) =>
          `<option value="${v}" ${d.durationMins === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="field"><span>Where? <small>(optional)</small></span>
        <input class="input" name="location" maxlength="120" placeholder="Trailhead, someone's place, address…" value="${esc(d.location)}"></label>
      <label class="field"><span>Details <small>(optional)</small></span>
        <textarea class="input" name="details" maxlength="1000" placeholder="What to bring, parking, anything else…">${esc(d.details)}</textarea></label>
      ${audienceField(d, "event")}
      ${dropped.length ? `<p class="hint" style="margin:0 0 14px"><b>${esc(namesText(dropped))}</b> said they're going but won't be invited any more. The event will disappear for them.</p>` : ""}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">${editing ? "Save changes" : "Post event"}</button>
    </form>`;
}

// Pick a time (creator only)
function blankOption() { return { id: "o" + Math.random().toString(36).slice(2, 8), value: "" }; }
function renderPlanSheet() {
  const p = findPlan(planDraft.planId);
  if (!p) return sheet.close();
  const filled = planDraft.options.filter((o) => o.value).length;
  sheet.innerHTML = `
    <form class="sheet-body" id="plan-form" novalidate>
      ${sheetHead("Pick a time")}
      <p class="hint" style="margin:-8px 0 14px">for <b>${esc(p.title)}</b>. Add one time to schedule it now, or a few to let people vote.</p>
      ${repeats(p) ? `<p class="hint" style="margin:-6px 0 14px">🔁 This repeats ${{ weekly: "every week", biweekly: "every 2 weeks", monthly: "every month on the same weekday", monthlydate: "every month on the same date" }[p.repeat]}, starting with the time you pick.</p>` : ""}
      ${planDraft.checkTime ? `<p class="hint" style="margin:-6px 0 14px">Your idea had a date but no time, so this starts at noon. <b>Set the right time below.</b></p>` : ""}
      <div class="field"><span>Time options</span>
        ${planDraft.options.map((o, i) => `
          <div class="time-row">
            <input class="input" type="datetime-local" data-opt="${o.id}" value="${esc(o.value)}" aria-label="Option ${i + 1}">
            ${planDraft.options.length > 1 ? `<button type="button" class="x" data-sheet="remove-opt" data-val="${o.id}" aria-label="Remove">×</button>` : ""}
          </div>`).join("")}
        ${planDraft.options.length < 5 ? `<button type="button" class="link-btn" data-sheet="add-opt">+ Add another option</button>` : ""}
      </div>
      <label class="field"><span>Where? <small>(optional)</small></span>
        <input class="input" name="location" maxlength="120" placeholder="Trailhead, someone's place, address…" value="${esc(planDraft.location)}"></label>
      <label class="field"><span>About how long?</span>
        <select class="input" name="duration">${LENGTHS.map(([v, l]) =>
          `<option value="${v}" ${planDraft.durationMins === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">${filled > 1 ? `Send a poll with ${filled} times` : "Schedule it"}</button>
    </form>`;
}

function renderProfileSheet() {
  const me = S.members[S.user.uid] || S.member;
  sheet.innerHTML = `
    <form class="sheet-body" id="profile-form" novalidate>
      ${sheetHead("You")}
      <label class="field"><span>Your name in the club</span>
        <input class="input" name="name" maxlength="40" value="${esc(me.name)}" required></label>
      <button class="btn" type="submit">Save name</button>
      ${NOTIFY_ON ? `<div class="group-row" style="margin-top:14px"><div><b>🔔 Notifications on this phone</b><br>
          <small class="hint">Invites, changes to plans you're in, comments and replies to you, and reminders you ask for</small></div>
          <button type="button" class="small-btn ${pushOn() ? "" : "primary"}" data-sheet="push">${pushOn() ? "Turn off" : "Turn on"}</button></div>` : ""}
      <div class="field" style="margin-top:22px"><span>Your private groups</span>
        ${S.groups.length ? S.groups.map((g) => `
          <div class="group-row"><div><b>👥 ${esc(g.name)}</b><br><small class="hint">${esc(namesText(g.memberIds))}</small></div>
            <button type="button" class="link-btn" data-sheet="delete-group" data-val="${esc(g.id)}">Delete</button></div>`).join("")
          : `<p class="hint">None yet. When you post an idea, choose people, then tap “Save as group”.</p>`}
      </div>
      <button class="btn secondary" type="button" data-sheet="signout">Sign out</button>
      <p class="hint" style="text-align:center;margin-top:14px">Signed in as ${esc(S.user.email)}</p>
    </form>`;
}

// ── Comments, for ideas, events and wall posts ──────────────
const TALK_PAGE = 100;
// post: used when it isn't in the loaded lists, such as when a notification opens the app.
function openTalk(kind, id, post = null) {
  S.talk?.stop?.();
  S.talk = { kind, id, post, max: TALK_PAGE, comments: [], loaded: false, replyTo: null, confirm: null, stop: null };
  watchComments();
  openSheet("talk");
}
function watchComments() {
  const talk = S.talk;
  talk.stop?.();
  talk.stop = api.watchComments(talk.kind, talk.id, talk.max, (comments) => {
    talk.comments = comments; talk.loaded = true; drawComments();
  }, (e) => { talk.loaded = true; toast(friendlyError(e)); drawComments(); });
}
sheet.addEventListener("close", () => {
  if (sheet.open && sheetKind === "talk") return;   // already reopened on another conversation
  S.talk?.stop?.();
  S.talk = null;
});
function talkPost() {
  const { kind, id, post } = S.talk;
  return (kind === "plans" ? findPlan(id) : S.wall?.posts.find((w) => w.id === id)) || post;
}
function renderTalkSheet() {
  const post = talkPost();
  if (!post) return sheet.close();
  const wall = S.talk.kind === "wall";
  sheet.innerHTML = `
    <div class="sheet-body talk">
      ${sheetHead(wall ? "Replies" : "Comments")}
      ${wall ? `<div class="talk-post">${wordsHead(post)}<p class="words">${esc(post.text)}</p></div>`
        : `<p class="hint" style="margin:-8px 0 8px">${esc(post.title)} · ${audienceLabel(post)}</p>`}
      <div id="talk-list"></div>
      <form id="talk-form" class="talk-form" novalidate>
        <p class="hint" id="talk-replying" hidden></p>
        <div class="talk-row">
          <textarea class="input" name="text" rows="1" maxlength="1000" aria-label="${wall ? "Your reply" : "Your comment"}" placeholder="${wall ? "Write a reply…" : "Add a comment…"}"></textarea>
          <button class="small-btn primary" type="submit">Send</button>
        </div>
      </form>
    </div>`;
  drawComments();
}
// Only redraws the list, so nobody loses what they're typing.
function drawComments() {
  const list = S.talk && sheet.querySelector("#talk-list");
  if (!list) return;
  const { kind, comments, loaded, max, replyTo } = S.talk;
  const replying = sheet.querySelector("#talk-replying");
  replying.hidden = !replyTo;
  if (replyTo) {
    replying.innerHTML = `Replying to ${replyTo.by === S.user.uid ? "yourself" : `<b>${esc(nameOf(replyTo.by))}</b>`}
      <button type="button" class="link-btn" data-sheet="cancel-reply">Cancel</button>`;
  }
  // Oldest conversation first, each with its replies underneath.
  const byId = new Map(comments.map((c) => [c.id, c]));
  const threads = new Map();
  [...comments].reverse().forEach((c) => {
    const key = c.thread || c.id;
    if (!threads.has(key)) threads.set(key, []);
    threads.get(key).push(c);
  });
  list.innerHTML = !loaded ? `<p class="hint">Loading…</p>`
    : (comments.length >= max ? `<button type="button" class="small-btn more" data-sheet="more-comments">See earlier</button>` : "")
      + [...threads].map(([key, all]) => {
        const first = byId.get(key);
        const replies = all.filter((c) => c !== first);
        return `<div class="thread">${first ? commentRow(first) : `<p class="hint">${comments.length >= max ? "Earlier comment" : "Deleted comment"}</p>`}
          ${replies.length ? `<div class="replies">${replies.map((c) => commentRow(c, byId.get(c.to))).join("")}</div>` : ""}</div>`;
      }).join("")
      + (comments.length ? "" : `<p class="hint">${kind === "wall" ? "No replies yet." : "No comments yet. This is a good place to work out the details."}</p>`);
}
function commentRow(c, answered) {
  const mine = c.by === S.user.uid;
  const post = talkPost();
  const canDelete = mine || (post && (post.createdBy || post.by) === S.user.uid);
  const sure = S.talk.confirm === c.id;
  // Say who a reply is for when it answers another reply.
  const to = answered && answered.id !== c.thread ? `to ${answered.by === S.user.uid ? "you" : esc(nameOf(answered.by))} · ` : "";
  return `<div class="comment">${wordsHead(c, to)}
    <p class="words">${esc(c.text)}</p>
    <div class="comment-btns"><button type="button" class="link-btn" data-sheet="reply" data-val="${esc(c.id)}">Reply</button>
      ${canDelete ? `<button type="button" class="link-btn ${sure ? "danger" : ""}" data-sheet="delete-comment" data-val="${esc(c.id)}">${sure ? "Tap again to delete" : "Delete"}</button>` : ""}</div></div>`;
}
async function sendComment(form) {
  const talk = S.talk, box = form.text;
  const text = box.value.trim();
  if (!text) return box.focus();
  const { replyTo } = talk;
  // Show it right away. It sends by itself once there's a connection.
  box.value = ""; box.style.height = "";
  talk.replyTo = null; drawComments();
  const sending = api.addComment(S.user.uid, talk.kind, talk.id, text,
    replyTo ? { to: replyTo.id, thread: replyTo.thread || replyTo.id } : undefined);
  if (!replyTo) sheet.scrollTop = sheet.scrollHeight;
  try { await sending; }
  catch (e) {
    toast(friendlyError(e));
    if (S.talk === talk && !box.value) { box.value = text; talk.replyTo = replyTo; drawComments(); }
  }
}
function renderWallSheet() {
  sheet.innerHTML = `
    <form class="sheet-body" id="wall-form" novalidate>
      ${sheetHead("Post on the wall")}
      <label class="field"><span>What's on your mind?</span>
        <textarea class="input" name="text" maxlength="1000" rows="4">${esc(wallDraft)}</textarea></label>
      <p class="hint" style="margin:-4px 0 14px">🌍 Everyone in the club can see this and reply.</p>
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Post</button>
    </form>`;
}

// The next dates of a repeating event. People skip single dates; the poster can
// call one off or end the series.
let datesPlanId = null;
let endingSeries = false;
function renderDatesSheet() {
  const p = findPlan(datesPlanId);
  if (!p) return sheet.close();
  const uid = S.user.uid;
  const mine = p.createdBy === uid;
  const going = p.interested.includes(uid);
  const mySkips = p.skips?.[uid] || [];
  const btn = (action, at, label) => `<button type="button" class="small-btn" data-sheet="${action}" data-val="${at}">${label}</button>`;
  sheet.innerHTML = `
    <div class="sheet-body">
      ${sheetHead("Coming dates")}
      <p class="hint" style="margin:-8px 0 8px">${esc(p.title)} · ${repeatLabel(p)}${going ? "" : ". Say you're going to pick which dates you can make."}</p>
      ${upcoming(p, Date.now(), 8).map((at) => {
        const off = isCancelled(p, at);
        const n = p.interested.filter((u) => !(p.skips?.[u] || []).includes(at)).length;
        return `<div class="date-line"><div class="${off ? "off" : ""}"><b>${fmtDay(at)}</b><br><small class="hint">${off ? "Cancelled" : `${fmtTime(at)} · ${n} going`}</small></div>
          <div class="date-btns">${going && !off ? btn("skip", at, mySkips.includes(at) ? "✓ Skipping" : "Skip") : ""}
          ${mine ? btn("cancel-date", at, off ? "Put back" : "Cancel date") : ""}</div></div>`;
      }).join("")}
      ${mine ? `<button type="button" class="link-btn ${endingSeries ? "danger" : ""}" style="margin-top:16px" data-sheet="end-series">${endingSeries ? "Tap again to end the whole series" : "End the whole series"}</button>` : ""}
    </div>`;
}
async function toggleSkip(p, at) {
  const now = Date.now(), current = (p.skips?.[S.user.uid] || []).filter((x) => x > now - 24 * 3600 * 1000);
  await api.setSkips(S.user.uid, p.id, current.includes(at) ? current.filter((x) => x !== at) : [...current, at]);
}

// Everyone who's in, for anyone who can see the plan
function renderWhoSheet() {
  const p = whoPlan;
  const title = p.status !== "scheduled" ? "Who's in" : endOf(p) < Date.now() ? "Who went" : "Who's going";
  const others = p.interested.filter((u) => u !== S.user.uid).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const list = p.interested.includes(S.user.uid) ? [S.user.uid, ...others] : others;
  sheet.innerHTML = `
    <div class="sheet-body">
      ${sheetHead(title)}
      <p class="hint" style="margin:-8px 0 8px">${esc(p.title)} · ${list.length} ${list.length === 1 ? "person" : "people"}</p>
      ${list.map((u) => `<div class="who-row">${face(u)}<span>${esc(nameOf(u))}${p.status === "scheduled" && skips(p, u) ? `<br><small class="hint">Skipping ${fmtDay(p.startAt)}</small>` : ""}</span>${u === p.createdBy ? `<small class="hint">Posted this</small>` : ""}</div>`).join("")
        || `<p class="hint">No one yet.</p>`}
    </div>`;
}

// Add to home screen, with a picture for each step (iPhone and iPad).
// Safari moved these buttons in versions 26 and 27, so the first steps differ.
const SHARE_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>`;
const PLUS_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;
const MENU_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`;
function renderInstallSheet() {
  const site = `<span class="pic-url">${esc(location.host)}</span>`;
  const row = (label, icon) => `<div class="pic"><div class="pic-row tap"><span>${label}</span>${icon}</div></div>`;
  const steps = [];
  if (IOS_OTHER_BROWSER) {
    steps.push([`Open this page in <b>Safari</b>. Copy the link, then paste it into Safari's address bar.`,
      `<button type="button" class="small-btn primary" data-sheet="copy-link">Copy link</button>`]);
    steps.push([`Sign in there. This guide will be waiting under <b>Show me how</b>.`, ""]);
  } else {
    if (SAFARI >= 27) {
      steps.push([`Tap the <b>three lines</b> in Safari's address bar. If you can't see them, tap the address first.`,
        `<div class="pic"><div class="pic-bar"><i class="tap">${MENU_ICON}</i>${site}</div></div>`]);
      steps.push([`Tap <b>Share</b>.`, row("Share", SHARE_ICON)]);
    } else if (SAFARI === 26) {
      steps.push([`Tap <b>•••</b> next to Safari's address bar. If you see a Share button instead, skip to step 2.`,
        `<div class="pic"><div class="pic-bar">${site}<i class="tap">•••</i></div></div>`]);
      steps.push([`Tap <b>Share</b>.`, row("Share", SHARE_ICON)]);
    } else {
      steps.push([`Tap the <b>Share</b> button in Safari.`,
        `<div class="pic"><div class="pic-bar">${site}<i class="tap">${SHARE_ICON}</i></div></div>`]);
    }
    steps.push([SAFARI >= 26 ? `Tap <b>View More</b>, then <b>Add to Home Screen</b>.` : `Scroll down and tap <b>Add to Home Screen</b>.`,
      row("Add to Home Screen", PLUS_ICON)]);
    steps.push([`${SAFARI >= 26 ? `Leave <b>Open as Web App</b> on, then tap` : "Tap"} <b>Add</b>.`,
      `<div class="pic"><div class="pic-row"><img src="icons/apple-touch-icon.png" alt="" width="36" height="36"><span>This Is Nice</span><b class="tap pic-add">Add</b></div></div>`]);
    steps.push([`Open <b>This Is Nice</b> from its new icon. You may need to sign in once more, with the same account.`, ""]);
  }
  sheet.innerHTML = `
    <div class="sheet-body">
      ${sheetHead("Put This Is Nice on your phone")}
      <p class="hint" style="margin:-8px 0 6px">It takes about a minute, and then it opens like any other app.</p>
      <ol class="guide">${steps.map(([text, pic]) => `<li><div><p>${text}</p>${pic}</div></li>`).join("")}</ol>
      <button type="button" class="btn secondary" data-sheet="close">Close</button>
    </div>`;
}

function openSheet(kind) {
  sheetKind = kind;
  ({ idea: renderIdeaSheet, event: renderEventSheet, plan: renderPlanSheet, profile: renderProfileSheet, revive: renderReviveSheet, dates: renderDatesSheet, who: renderWhoSheet, talk: renderTalkSheet, wall: renderWallSheet, install: renderInstallSheet })[kind]();
  if (!sheet.open) sheet.showModal();
}
function rerenderSheet() {
  // Keep scroll position when the sheet redraws.
  const body = sheet.querySelector(".sheet-body");
  const y = sheet.scrollTop;
  if (body) openSheet(sheetKind);
  sheet.scrollTop = y;
}
function sheetError(msg) {
  const el = sheet.querySelector("#sheet-error");
  if (el) { el.textContent = msg; el.hidden = false; }
}

sheet.addEventListener("click", async (e) => {
  if (e.target === sheet) return sheet.close();
  const el = e.target.closest("[data-sheet]");
  if (!el) return;
  const val = el.dataset.val;
  const d = sheetKind === "event" ? eventDraft : sheetKind === "revive" ? reviveDraft : S.draft;
  switch (el.dataset.sheet) {
    case "close": sheet.close(); break;
    case "copy-link":
      try { await navigator.clipboard.writeText(location.origin + location.pathname); el.textContent = "Copied ✓"; }
      catch (ex) { el.outerHTML = `<input class="input" readonly value="${esc(location.origin + location.pathname)}">`; }
      break;
    case "when": d.when = val; d.dated = false; rerenderSheet(); break;
    case "dated": d.dated = true; rerenderSheet(); break;
    case "repeat": d.repeat = val; rerenderSheet(); break;
    case "step": d.minPeople = Math.min(40, Math.max(2, d.minPeople + Number(val))); rerenderSheet(); break;
    case "audience": d.audience = val; rerenderSheet(); break;
    case "person": d.picked.has(val) ? d.picked.delete(val) : d.picked.add(val); rerenderSheet(); break;
    case "group": {
      const g = S.groups.find((x) => x.id === val);
      if (!g) break;
      const ids = g.memberIds.filter((u) => S.members[u] && u !== S.user.uid);
      const all = ids.every((u) => d.picked.has(u));
      ids.forEach((u) => (all ? d.picked.delete(u) : d.picked.add(u)));
      rerenderSheet();
      break;
    }
    case "save-group": {
      const name = sheet.querySelector("#group-name").value.trim();
      if (!name) { sheet.querySelector("#group-name").focus(); break; }
      try { await api.saveGroup(S.user.uid, name, [...d.picked]); toast(`Saved “${name}”`); rerenderSheet(); }
      catch (ex) { sheetError(friendlyError(ex)); }
      break;
    }
    case "delete-group":
      try { await api.deleteGroup(S.user.uid, val); rerenderSheet(); } catch (ex) { toast(friendlyError(ex)); }
      break;
    case "reply":
      S.talk.replyTo = S.talk.comments.find((c) => c.id === val);
      drawComments();
      sheet.querySelector("#talk-form textarea").focus();
      break;
    case "cancel-reply": S.talk.replyTo = null; drawComments(); break;
    case "more-comments": S.talk.max += TALK_PAGE; watchComments(); break;
    case "delete-comment": {
      const talk = S.talk;
      if (talk.confirm !== val) { talk.confirm = val; drawComments(); break; }
      talk.confirm = null;
      if (talk.replyTo?.id === val) talk.replyTo = null;
      try { await api.deleteComment(talk.kind, talk.id, val); } catch (ex) { toast(friendlyError(ex)); }
      drawComments();
      break;
    }
    case "add-opt": planDraft.options.push(blankOption()); rerenderSheet(); break;
    case "remove-opt": planDraft.options = planDraft.options.filter((o) => o.id !== val); rerenderSheet(); break;
    case "signout": sheet.close(); await turnOffPush(); api.signOut(); break;
    case "skip":
    case "cancel-date": {
      const p = findPlan(datesPlanId), at = Number(val);
      el.disabled = true;
      try {
        if (el.dataset.sheet === "skip") await toggleSkip(p, at);
        else {
          const kept = (p.skipDates || []).filter((x) => x > Date.now() - 24 * 3600 * 1000);
          await api.cancelDates(p.id, kept.includes(at) ? kept.filter((x) => x !== at) : [...kept, at]);
        }
      } catch (ex) { toast(friendlyError(ex)); }
      if (sheetKind === "dates" && sheet.open) rerenderSheet();
      break;
    }
    case "end-series": {
      if (!endingSeries) { endingSeries = true; rerenderSheet(); break; }
      const p = findPlan(datesPlanId);
      sheet.close();
      // Nothing to look back on if it never started, so just remove it.
      try { if (started(p)) await api.endSeries(p.id); else await api.deletePlan(p.id); toast("Series ended"); }
      catch (ex) { toast(friendlyError(ex)); }
      break;
    }
    case "push":
      el.disabled = true;
      if (pushOn()) { await turnOffPush(); toast("Notifications are off on this phone"); render(); }
      else if (await turnOnPush()) toast("Notifications are on 🔔");
      if (sheetKind === "profile" && sheet.open) rerenderSheet();
      break;
  }
});

sheet.addEventListener("input", (e) => {
  const t = e.target;
  if (sheetKind === "wall") wallDraft = t.value;
  if (sheetKind === "talk") { t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight + 3, 140)}px`; }
  if (sheetKind === "idea" && t.name === "title") S.draft.title = t.value;
  if (sheetKind === "idea" && t.name === "details") S.draft.details = t.value;
  if (sheetKind === "idea" && t.name === "date") S.draft.date = t.value;
  if (sheetKind === "revive" && t.name === "date") reviveDraft.date = t.value;
  if (sheetKind === "idea" && t.name === "time") S.draft.time = t.value;
  if (sheetKind === "revive" && t.name === "time") reviveDraft.time = t.value;
  if (sheetKind === "event") {
    if (t.name === "title") eventDraft.title = t.value;
    if (t.name === "details") eventDraft.details = t.value;
    if (t.name === "start") eventDraft.value = t.value;
    if (t.name === "location") eventDraft.location = t.value;
    if (t.name === "duration") eventDraft.durationMins = Number(t.value);
  }
  if (sheetKind === "plan") {
    if (t.dataset.opt) {
      planDraft.options.find((o) => o.id === t.dataset.opt).value = t.value;
      const n = planDraft.options.filter((o) => o.value).length;
      sheet.querySelector('[type="submit"]').textContent = n > 1 ? `Send a poll with ${n} times` : "Schedule it";
    }
    if (t.name === "location") planDraft.location = t.value;
    if (t.name === "duration") planDraft.durationMins = Number(t.value);
  }
});
sheet.addEventListener("change", (e) => {
  if (sheetKind === "plan" && e.target.name === "duration") planDraft.durationMins = Number(e.target.value);
  if (sheetKind === "event" && e.target.name === "duration") eventDraft.durationMins = Number(e.target.value);
  if (sheetKind === "idea" && e.target.name === "date") S.draft.date = e.target.value;
  if (sheetKind === "revive" && e.target.name === "date") reviveDraft.date = e.target.value;
  if (sheetKind === "idea" && e.target.name === "time") S.draft.time = e.target.value;
  if (sheetKind === "revive" && e.target.name === "time") reviveDraft.time = e.target.value;
  if (sheetKind === "event" && e.target.name === "start") {
    eventDraft.value = e.target.value;
    if (eventDraft.repeat !== "none") rerenderSheet();   // the "Every Friday" text follows the date
  }
});

sheet.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('[type="submit"]');
  const uid = S.user.uid;

  if (sheetKind === "talk") return sendComment(e.target);

  if (sheetKind === "wall") {
    const text = wallDraft.trim();
    if (!text) return sheetError("Write something first.");
    btn.disabled = true;
    try {
      await api.addWallPost(uid, { text, audience: "everyone", visibleTo: [uid] });
      wallDraft = "";
      sheet.close(); window.scrollTo(0, 0);
      toast("Posted 💬");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "idea") {
    const d = S.draft;
    const title = d.title.trim();
    if (!title) return sheetError("Give your idea a short title.");
    const { when, activeUntil, error } = readWhen(d);
    if (error) return sheetError(error);
    if (d.audience === "people" && !d.picked.size) return sheetError("Pick at least one person, or choose Everyone.");
    btn.disabled = true;
    try {
      await api.createPlan(uid, {
        title, details: d.details.trim(), when, activeUntil, minPeople: d.minPeople,
        audience: d.audience, repeat: d.repeat,
        visibleTo: d.audience === "people" ? [uid, ...d.picked] : [uid]
      });
      S.draft = freshDraft();
      sheet.close();
      toast("Idea posted! 🎈");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "revive") {
    const { error, ...time } = readWhen(reviveDraft);
    if (error) return sheetError(error);
    btn.disabled = true;
    try {
      await api.reviveIdea(reviveDraft.planId, time);
      S.past?.items.delete(reviveDraft.planId);
      sheet.close(); render(); window.scrollTo(0, 0);
      toast("It's back on the list 🎈");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "event") {
    const d = eventDraft;
    const title = d.title.trim();
    if (!title) return sheetError("Give your event a short title.");
    if (!d.value) return sheetError("Add a date and time.");
    if (d.audience === "people" && !d.picked.size) return sheetError("Pick at least one person, or choose Everyone.");
    // Only a new time has to be in the future, so you can still fix details once an event has started.
    const sameTime = d.planId && d.value === d.originalValue;
    // A series keeps its first date unless its time or rhythm changed.
    const startAt = sameTime && d.repeat === d.originalRepeat ? d.startAt : new Date(d.value).getTime();
    if (!sameTime && startAt < Date.now()) return sheetError("That time is in the past.");
    const data = {
      title, details: d.details.trim(), startAt, durationMins: d.durationMins, location: d.location.trim(),
      audience: d.audience, visibleTo: d.audience === "people" ? [uid, ...d.picked] : [uid]
    };
    if (d.repeat !== "none" || (d.planId && d.originalRepeat !== "none")) data.repeat = d.repeat;
    btn.disabled = true;
    try {
      if (d.planId) await api.editEvent(d.planId, data, droppedBy(d, S.plans.find((x) => x.id === d.planId)));
      else await api.createEvent(uid, data);
      sheet.close();
      toast(d.planId ? "Event updated" : "Event posted! 📅");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "plan") {
    const options = planDraft.options.filter((o) => o.value)
      .map((o) => ({ id: o.id, startAt: new Date(o.value).getTime() }))
      .sort((a, b) => a.startAt - b.startAt);
    if (!options.length) return sheetError("Add at least one date and time.");
    if (options.some((o) => o.startAt < Date.now())) return sheetError("One of those times is in the past.");
    btn.disabled = true;
    try {
      await api.planIt(planDraft.planId, { options, location: planDraft.location.trim(), durationMins: planDraft.durationMins,
        repeat: findPlan(planDraft.planId)?.repeat });
      sheet.close();
      S.tab = "events"; render();
      toast(options.length === 1 ? "It's on! 📅" : "Poll sent: friends can vote now 🗳️");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "profile") {
    const name = e.target.name.value.trim();
    if (!name) return;
    try { await api.updateName(uid, name); toast("Saved"); } catch (ex) { toast(friendlyError(ex)); }
  }
});

// ── Taps on the main screen ─────────────────────────────────
$app.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;
  const p = id ? findPlan(id) : null;
  if (!action.startsWith("delete") && S.confirmDelete) { S.confirmDelete = null; render(); }

  switch (action) {
    case "google":
      S.busy = true; S.authError = ""; render();
      try { await api.signInWithGoogle(); } catch (ex) { S.authError = friendlyError(ex); }
      S.busy = false; render();
      break;
    case "mode-create": S.authMode = "create"; S.authError = ""; render(); break;
    case "mode-signin": S.authMode = "signin"; S.authError = ""; render(); break;
    case "forgot": {
      const email = $app.querySelector('[name="email"]')?.value.trim();
      if (!email) { S.authError = "Type your email above first, then tap “Forgot password”."; render(); break; }
      try { await api.resetPassword(email); toast("Check your email for a reset link."); }
      catch (ex) { S.authError = friendlyError(ex); render(); }
      break;
    }
    case "signout": api.signOut(); break;
    case "profile": openSheet("profile"); break;
    case "who": if (p) { whoPlan = p; openSheet("who"); } break;
    case "new-idea": openSheet("idea"); sheet.querySelector('[name="title"]').focus(); break;
    case "new-event": eventDraft = freshEvent(); openSheet("event"); sheet.querySelector('[name="title"]').focus(); break;
    case "edit-event": if (p) { eventDraft = eventDraftFrom(p); openSheet("event"); } break;
    case "plan-it":
      planDraft = { planId: id, options: [blankOption()], location: "", durationMins: 120 };
      if (ideaDate(p?.when)) {   // start from the date on the idea
        const { date, time, ms } = ideaDate(p.when);
        if (ms > Date.now()) {
          planDraft.options[0].value = `${date}T${time || "12:00"}`;
          planDraft.checkTime = !time;
        }
      }
      openSheet("plan");
      break;
    case "tab":
      closeAlbum();
      S.tab = el.dataset.tab; render(); window.scrollTo(0, 0);
      if (S.tab === "wall" && !S.wall) watchWall();
      if (PHOTOS_ON && S.tab === "albums" && !S.past) loadPast("scheduled");
      break;
    case "talk": if (p) openTalk("plans", id); break;
    case "talk-wall": openTalk("wall", el.dataset.post); break;
    case "new-wall-post": openSheet("wall"); sheet.querySelector("textarea").focus(); break;
    case "more-wall": watchWall(S.wall.max + WALL_PAGE); break;
    case "delete-wall-post": {
      const post = el.dataset.post;
      if (S.confirmDelete !== post) { S.confirmDelete = post; render(); break; }
      S.confirmDelete = null;
      try { await api.deleteWallPost(post); toast("Deleted"); } catch (ex) { toast(friendlyError(ex)); }
      render();
      break;
    }
    case "show-past":
      S.past ||= newPast();
      S.past.open = true;
      if (S.past.next !== null && !pastPlans().length) loadPast("scheduled"); else render();
      break;
    case "show-older":
      S.past ||= newPast();
      S.past.ideasOpen = true;
      if (S.past.next !== null && !olderIdeas().length) loadPast("idea"); else render();
      break;
    case "revive":
      openRevive(p);
      break;
    case "more-past": loadPast(el.dataset.kind); break;
    case "open-album": openAlbum(id); break;
    case "close-album": closeAlbum(); render(); if (!S.past) loadPast("scheduled"); break;
    case "more-photos": S.album.max += 60; watchAlbum(); break;
    case "add-photos": picker.click(); break;
    case "view-photo": viewPhoto(el.dataset.photo); break;
    case "reset-demo": api.resetDemo(); toast("Demo data reset"); break;
    case "hide-tip": S.installTipHidden = true; writeLocal("nice-install-tip-hidden", "1"); render(); break;
    case "push-on": if (await turnOnPush()) toast("Notifications are on 🔔"); break;
    case "hide-push-tip": writeLocal("nice-push-tip-hidden", "1"); render(); break;
    case "remind": {
      const on = !S.reminders.has(id);
      if (on && !pushOn() && !(await turnOnPush())) break;
      try {
        await api.setReminder(S.user.uid, id, on);
        toast(on ? `We'll remind you the day before${repeats(p) ? " each date" : ""} 🔔` : "Reminder removed");
      } catch (ex) { toast(friendlyError(ex)); }
      break;
    }
    case "install-guide": openSheet("install"); break;
    case "install":
      if (S.installPrompt) { S.installPrompt.prompt(); S.installPrompt = null; render(); }
      break;

    case "toggle-in": {
      if (!p || S.pending.has(id)) break;
      const join = !p.interested.includes(S.user.uid);
      S.pending.add(id); render();
      try {
        await api.setAnswer(S.user.uid, id, join ? "going" : null);
        if (join && p.status === "scheduled") toast("You're going! Add it to your calendar below. 📅");
        else if (join && p.status === "idea" && p.interested.length + 1 === p.minPeople) toast("That's enough people, it's happening! 🎉");
      } catch (ex) { toast(friendlyError(ex)); }
      S.pending.delete(id); render();
      break;
    }
    case "decline": {
      if (!p || S.pending.has(id)) break;
      const undo = (p.declined || []).includes(S.user.uid);
      S.pending.add(id); render();
      try {
        await api.setAnswer(S.user.uid, id, undo ? null : "declined");
        toast(undo ? "Moved back to All" : "Moved to “Not going”. You can change your answer there.");
      } catch (ex) { toast(friendlyError(ex)); }
      S.pending.delete(id); render();
      break;
    }
    case "filter": S.eventFilter = el.dataset.val; render(); break;
    case "vote": {
      if (!p || S.pending.has(id)) break;
      const mine = new Set((p.votes || {})[S.user.uid] || []);
      mine.has(el.dataset.opt) ? mine.delete(el.dataset.opt) : mine.add(el.dataset.opt);
      S.pending.add(id); render();
      try { await api.vote(S.user.uid, id, [...mine]); } catch (ex) { toast(friendlyError(ex)); }
      S.pending.delete(id); render();
      break;
    }
    case "lock": {
      const opt = p?.options.find((o) => o.id === el.dataset.opt);
      if (!opt) break;
      try { await api.lockTime(id, opt.startAt, p.durationMins || 120, p.repeat); toast(`Locked in: ${fmtWhen(opt.startAt)} 📅`); }
      catch (ex) { toast(friendlyError(ex)); }
      break;
    }
    case "dates": datesPlanId = id; endingSeries = false; openSheet("dates"); break;
    case "skip-next":
      try { await toggleSkip(p, p.startAt); } catch (ex) { toast(friendlyError(ex)); }
      break;
    case "ics": if (p) downloadIcs(p); break;
    case "delete": {
      if (S.confirmDelete !== id) { S.confirmDelete = id; render(); break; }
      S.confirmDelete = null;
      try { await api.deletePlan(id); S.past?.items.delete(id); render(); toast("Deleted"); } catch (ex) { toast(friendlyError(ex)); render(); }
      break;
    }
  }
});

$app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  let justJoined = false;
  if (f.id === "auth-form") {
    const email = f.email.value.trim(), password = f.password.value;
    const name = f.name ? f.name.value.trim() : "";
    if (S.authMode === "create" && !name) { S.authError = "Tell us your name."; return render(); }
    if (!email || !password) { S.authError = "Enter your email and password."; return render(); }
    S.busy = true; S.authError = ""; render();
    try {
      if (S.authMode === "create") await api.createAccount(name, email, password);
      else await api.signInWithEmail(email, password);
    } catch (ex) { S.authError = friendlyError(ex); }
    S.busy = false; render();
  }
  if (f.id === "join-form") {
    const name = f.name.value.trim(), code = f.invite.value.trim();
    if (!name || !code) { S.joinError = "Enter your name and the invite code."; return render(); }
    S.busy = true; S.joinError = ""; render();
    try {
      await api.joinClub(S.user.uid, name, code);
      writeLocal("nice-invite", code);
      S.member = await api.getMembership(S.user.uid);
      startWatching();
      justJoined = true;
      toast(`Welcome to the club, ${name}! 👋`);
    } catch (ex) {
      S.joinError = String(ex?.code || "").includes("permission-denied")
        ? "That invite code didn't work. Double-check it with whoever invited you."
        : friendlyError(ex);
    }
    S.busy = false; render();
    if (justJoined && IOS && !isInstalled()) openSheet("install");
  }
});

// ── Installable app bits ────────────────────────────────────
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  S.installPrompt = e;
  render();
});
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => { /* app still works without it */ });
}
// Keep "5m ago" labels fresh.
setInterval(() => {
  if (!S.member || sheet.open) return;
  S.plans = S.plans.map(withNextDate);
  render();
}, 60000);
