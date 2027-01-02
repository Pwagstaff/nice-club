// This Is Nice Social Club — app screens and behavior.
// Ideas with "I'm in", choosing who sees an idea (everyone or
// picked people, with private saved groups), time polls, scheduled events
// (made from an idea or posted directly, and editable by whoever posted them),
// "Add to calendar" for iPhone and Google Calendar, comments, a wall,
// photo albums, and three looks to choose from (looks.js).

import { firebaseConfig, pushKey } from "./firebase-config.js";
import { ZONE, repeats, upcoming, nextDate, lastDate, isCancelled, repeatLabel, repeatRule, wallStamp } from "./functions/repeat.js";
import { LOOKS, ICO, SC, appIcon, picture, picName } from "./looks.js";

const DEMO = !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith("PASTE");
const { createBackend } = DEMO
  ? await import("./backend-demo.js")
  : await import("./backend-firebase.js");
const api = createBackend(firebaseConfig, pushKey);
// Needs Firebase Storage (SETUP.md, step 8). Set to false to hide albums.
const PHOTOS_ON = true;

// ── App state ───────────────────────────────────────────────
// A new post. "when" is a rough time, PICK or VOTE. sure: it's an event, not an idea.
const PICK = "Pick a date", VOTE = "Vote on dates";
const freshDraft = () => ({ hosts: new Set(), title: "", details: "", location: "", when: "This weekend", get dated() { return this.when === PICK; }, date: "", time: "", dates: ["", ""],
  sure: true, durationMins: 120, repeat: "none", minPeople: 3, audience: "everyone", picked: new Set(), pic: "", own: "", show: {} });
const S = {
  user: undefined,       // signed-in account (undefined = still checking)
  door: null,            // not a member: { asked, removed, invited }
  owners: [],            // who runs the club
  people: null,          // for the owner: { requests, reports, invites, removed }
  member: null,          // this person's club membership (undefined = still checking)
  members: {},           // uid → { name }
  groups: [],            // my private saved groups
  plans: [],             // everything I can see, newest first
  plansLoaded: false,
  eventFilter: "all",    // Events tab: "all" | "going" | "declined"
  past: null,            // past events, once asked for: { open, loading, items: Map, next, ideasOpen }
  album: null,           // open photo album: { planId, plan, max, photos, loaded, stop }
  covers: new Map(),     // album covers fetched so far: plan id → { n, thumbs }
  talk: null,            // open comments: { kind: "plans" | "album" | "wall", id, post, at, max, comments, loaded, replyTo, confirm, stop }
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
let unwatch = [], stopMembership = null;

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
function whenText(p) {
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
  return text;
}

// One of the seven people colors in the current look, always the same for a person.
function faceColor(uid) {
  let n = 0; for (const c of uid) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return `var(--p${n % 7 + 1})`;
}
function nameOf(uid) { return uid === S.user?.uid ? "You" : (S.members[uid]?.name || "Someone"); }
function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}
function face(uid) {
  const n = uid === S.user?.uid ? (S.members[uid]?.name || "You") : nameOf(uid);
  return `<i class="face" style="--c:${faceColor(uid)}" title="${esc(n)}">${esc(initials(n))}</i>`;
}
function namesText(uids) {
  const names = uids.map(nameOf);
  return names.length <= 3 ? listText(names) : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}
// "You", "You and Alex", "You, Alex and Priya"
const listText = (names) => names.join(", ").replace(/, ([^,]*)$/, " and $1");
function meFirst(uids) {
  const me = S.user.uid;
  return uids.includes(me) ? [me, ...uids.filter((u) => u !== me)] : uids;
}
// Who a post is for. "Everyone" is written out as everyone in the club right now.
const visibleFor = (d, old) => (d.audience === "people" ? [...new Set([S.user.uid, ...(d.hosts || []), ...d.picked])]
  : old?.audience === "everyone" ? old.visibleTo : [...new Set([S.user.uid, ...(d.hosts || []), ...Object.keys(S.members)])]);
// Members who joined after an "Everyone" post, so they don't see it.
const newSince = (p) => (p.audience === "everyone" ? notInvited(p) : []);
const notInvited = (p) => otherMembers().filter((m) => !p.visibleTo.includes(m.uid));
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

const INVITE_KEY = "nice-join";   // the code from a personal invite link, until it's used
const cleanCode = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
const USED_INVITE = "That invite has been used, or it's more than 30 days old. You can still ask to join.";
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
    "used-invite": USED_INVITE,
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
  stopMembership?.();
  googleTry = null;
  S.member = u ? undefined : null;
  S.door = null; S.joinError = ""; S.joining = false;
  render();
  if (!u) return;
  stopMembership = api.watchMembership(uid, onMembership, (e) => { if (!S.member) { S.member = null; S.joinError = friendlyError(e); checkDoor(); } });
});
// Also happens later: when the owner lets someone in, or removes them.
function onMembership(m) {
  const joined = m && (S.joining || S.door);
  S.member = m;
  if (!m) {
    stopWatching();
    if (sheet.open) sheet.close();
    if (viewer.open) viewer.close();
    writeLocal(PUSH_KEY, "");
    render();
    return checkDoor();
  }
  S.door = null; S.joining = false;
  writeLocal(INVITE_KEY, "");
  startWatching();
  render();
  if (joined) toast(`Welcome to the club, ${m.name}!`);
  if (PREVIEW_GUIDE || (joined && IOS && !isInstalled())) openSheet("install");
}

function startWatching() {
  stopWatching();
  const uid = S.user.uid;
  unwatch.push(api.watchMembers((m) => { S.members = m; render(); drawComments(); }));
  unwatch.push(api.watchGroups(uid, (g) => { S.groups = g; render(); }));
  unwatch.push(api.watchPlans(uid, (p) => { S.plans = p.map(withNextDate); S.plansLoaded = true; render(); },
    (e) => toast(friendlyError(e))));
  if (NOTIFY_ON) unwatch.push(api.watchReminders(uid, (r) => { S.reminders = r; render(); }));
  if (S.tab === "wall") watchWall();
  watchPeople(uid);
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
  if (S.talk) { stopTalk(); sheet.close(); }
  S.wall?.stop?.();
  S.wall = null;
  S.past = null;
  S.covers.clear();
  S.plans = []; S.plansLoaded = false; S.members = {}; S.groups = [];
  S.owners = []; S.people = null;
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
  return `<div class="install-tip">${ICO.bell}<p>Hear about new invites and changes to your plans.
      <button class="link-btn strong" data-action="push-on" ${S.pushBusy ? "disabled" : ""}>${S.pushBusy ? "Turning on…" : "Turn on notifications"}</button></p>
    <button data-action="hide-push-tip" aria-label="Dismiss">${ICO.x}</button></div>`;
}

// Opening a notification lands on its idea or event ("abc"), the comments on
// one ("comments:abc"), its album ("album:abc"), a wall post ("wall:abc"),
// or for the owner, the page of people ("people:abc").
let linked = new URLSearchParams(location.search).get("open");
const invitedWith = cleanCode(new URLSearchParams(location.search).get("join") || "");
if (invitedWith) writeLocal(INVITE_KEY, invitedWith);
if (linked || invitedWith) history.replaceState(null, "", location.pathname);
async function openLinked() {
  if (!linked || !S.member) return;
  const [, view, id] = /^(?:(comments|album|wall|people):)?(.*)$/.exec(linked);
  linked = null;
  if (view === "people") { closeAlbum(); render(); return openSheet("people"); }
  if (view === "wall") return openWallPost(id);
  let p;
  try { p = await api.getPlan(id); } catch (e) { return toast(friendlyError(e)); }
  if (!p) return toast("That one isn't available any more.");
  p = withNextDate(p);
  if (view === "album") { openAlbum(id, p); return openTalk("album", id, { post: p }); }
  closeAlbum();
  S.tab = p.status === "idea" ? "ideas" : "events";
  render();
  if (!view && p.status === "idea" && isOver(p) && isHost(p)) return openRevive(p);
  openTalk("plans", id, { post: p, end: view === "comments" });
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
const findPlan = (id) => S.plans.find((p) => p.id === id) || S.past?.items.get(id)
  || [S.talk?.kind !== "wall" && S.talk?.post, S.album?.plan].find((p) => p && p.id === id);
// Past events aren't live. While one is open, follow it so its likes and counts stay right.
function freshen(p) {
  p = withNextDate(p);
  if (S.past?.items.has(p.id)) S.past.items.set(p.id, p);
  if (S.talk?.id === p.id) S.talk.post = p;
  if (S.album?.planId === p.id) S.album.plan = p;
  render();
}
const follow = (id) => (S.plans.some((p) => p.id === id) ? null : api.watchPlan(id, freshen));
function morePastButton(kind) {
  if (S.past?.loading) return `<p class="hint more">Loading…</p>`;
  return S.past?.next === null ? "" : `<button class="link-btn more" data-action="more-past" data-kind="${kind}">See more</button>`;
}

// ── Looks ───────────────────────────────────────────────────
// Each person picks one, kept on their phone. Shoebox is the usual one.
const LOOK_KEY = "nice-look";
let look = Object.hasOwn(LOOKS, readLocal(LOOK_KEY) || "") ? readLocal(LOOK_KEY) : "shoe";
function useLook(id) {
  look = id;
  writeLocal(LOOK_KEY, id);
  document.body.className = `app d-${id}`;
  document.querySelector('meta[name="theme-color"]').content = LOOKS[id].bar;
}
useLook(look);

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
  drawMore();
}

// The button always works, even while an earlier try is waiting. In the iPhone's
// home-screen app, Firebase can't tell when Google's window was closed or never
// opened, so a try may never finish. Trying again cancels the one before it.
let googleTry = null;
async function tryGoogle() {
  const mine = googleTry = {};
  S.authError = "";
  const trying = api.signInWithGoogle();   // first, so the phone still counts it as part of the tap
  render();
  let error = "";
  try { await trying; } catch (ex) { error = friendlyError(ex); }
  if (googleTry !== mine) return;
  googleTry = null;
  S.authError = error;
  if (!S.user) render();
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
        ${readLocal(INVITE_KEY) ? `<div class="demo-banner"><span><b>You're invited!</b> Make an account to join, or sign in if you have one.</span></div>` : ""}
        <button class="btn secondary" data-action="google">Continue with Google</button>
        ${googleTry ? `<p class="hint center">Finish in the Google window. If nothing opened, or you closed it, tap the button again.</p>` : ""}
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

// Signed in, but not a member: use a personal invite, or ask to be let in.
// Once the owner says yes, watchMembership opens the app by itself.
function renderJoin() {
  const d = S.door;
  if (!d) {
    $app.innerHTML = `<div class="splash"><img src="icons/icon-192.png" alt="Loading" width="72" height="72"></div>`;
    return;
  }
  const [title, words] = d.removed ? ["You're not in the club", "This account can't join right now. If that seems wrong, talk to whoever runs the club."]
    : d.asked ? ["You're on the list", "The person who runs the club has your request. This page opens by itself when they let you in, or you can come back later."]
    : d.invited ? ["You're invited", "One last step: tell us your name."]
    : ["Want to join?", "The person who runs the club lets new people in. They'll see your name and email."];
  $app.innerHTML = `
    <main class="center-screen">
      <div class="panel">
        <div class="hero">
          <img src="icons/icon-192.png" alt="">
          <h1>${title}</h1>
          <p>${words}</p>
        </div>
        ${d.removed || d.asked ? "" : `<form id="join-form" novalidate>
          <label class="field"><span>What should friends call you?</span>
            <input class="input" name="name" maxlength="40" autocomplete="nickname" value="${esc(d.name ?? S.user.name)}" required></label>
          ${d.invited ? "" : `<label class="field"><span>Invite code <small>(if someone sent you one)</small></span>
            <input class="input" name="code" maxlength="14" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(d.code || "")}"></label>`}
          ${DEMO && !d.invited ? `<p class="hint">Demo mode: skip the code and you'll be let in after a moment.</p>` : ""}
          ${S.joinError ? `<p class="error">${esc(S.joinError)}</p>` : ""}
          <button class="btn" type="submit" ${S.busy ? "disabled" : ""}>${d.invited ? "Join the club" : "Ask to join"}</button>
        </form>`}
        <p class="switch">Signed in as ${esc(S.user.email)} · <button data-action="signout">Sign out</button></p>
      </div>
    </main>`;
}
async function checkDoor() {
  const uid = S.user.uid, code = readLocal(INVITE_KEY) || "";
  let door;
  try { door = await api.checkDoor(uid, code); }
  catch (e) { door = { asked: false, removed: false, invited: false }; S.joinError = friendlyError(e); }
  if (S.user?.uid !== uid || S.member) return;
  if (code && !door.invited && !door.asked && !door.removed && !S.joinError) S.joinError = USED_INVITE;
  S.door = door;
  render();
}

const TABS = [["ideas", "bulb", "Ideas"], ["events", "cal", "Events"], ["wall", "wall", "Wall"], ["albums", "cam", "Albums"]];
function renderMain() {
  if (S.album) { $app.innerHTML = albumView(); return; }
  const pollsForMe = S.plans.filter((p) => p.status === "polling" && !(p.declined || []).includes(S.user.uid)
    && !(p.votes && p.votes[S.user.uid])).length;
  const pages = { ideas: ideasTab, events: eventsTab, wall: wallTab, albums: albumsTab };
  $app.innerHTML = `
    <header class="hd"><span class="mk">${appIcon(look)}</span><b>This Is Nice</b>
      <button class="look" data-action="looks" aria-label="Choose your look">${ICO.palette}</button>
      <button class="me-btn" data-action="profile" aria-label="Your name, groups and notifications">${face(S.user.uid)}${toDo() ? `<i class="badge" aria-label="${toDo()} waiting for you">${toDo()}</i>` : ""}</button>
      <button class="post" data-action="new-post">${ICO.plus}Post</button></header>
    <main class="scr">
      ${DEMO ? `<div class="demo-banner"><span>Demo mode: data stays on this device.</span>
        <button data-action="reset-demo">Reset</button></div>` : ""}
      ${doorTip() || installTip() || pushTip()}
      ${pages[S.tab]()}
    </main>
    <nav class="nv">${TABS.map(([id, icon, label]) => `<button data-action="tab" data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ""}>
      ${ICO[icon]}${id === "events" && pollsForMe ? `<i class="badge" aria-label="${pollsForMe} to vote on">${pollsForMe}</i>` : ""}<span>${label}</span></button>`).join("")}</nav>`;
}
const pageTitle = (text) => `<div class="h2"><h2>${text}</h2></div>`;

// ── Pieces that every look uses ─────────────────────────────
const isIn = (p) => p.interested.includes(S.user.uid);
const isMine = (p) => p.createdBy === S.user.uid;
// Co-hosts can edit, pick the time and invite people. Only the poster can
// choose co-hosts, delete it, or end a series.
const coHosts = (p) => (p.hosts || []).filter((u) => S.members[u]);
const isHost = (p) => isMine(p) || (p.hosts || []).includes(S.user.uid);
const hostNames = (p) => namesText([p.createdBy, ...coHosts(p)]);
const isOver = (p) => (p.status === "scheduled" ? endOf(p) : p.status === "idea" ? ideaEnd(p) : Infinity) < Date.now();
const spotsLeft = (p) => p.minPeople - p.interested.length;
const dots = (...parts) => parts.filter(Boolean).join(" · ");
const busy = (p) => (S.pending.has(p.id) ? "disabled" : "");
const picks = (p) => (isHost(p) ? "You pick" : coHosts(p).length ? "The hosts pick" : `${esc(nameOf(p.createdBy))} picks`);
// Short label for who can see something. Everyone is the usual, so cards leave it out.
function audienceText(p) {
  if (p.audience === "everyone") return "Everyone";
  const n = p.visibleTo.length;
  return `${n} ${n === 1 ? "person" : "people"}`;
}
const onlySome = (p) => (p.audience === "everyone" ? "" : `${ICO.lock}${audienceText(p)}`);
const whereLine = (p) => dots(fmtTime(p.startAt), esc(p.location || ""), onlySome(p));
const canPlan = (p) => isHost(p) && p.status === "idea" && !isOver(p) && spotsLeft(p) <= 0;

function inButton(p, label = "I'm in") {
  const on = isIn(p);
  return `<button class="in" data-action="toggle-in" data-id="${esc(p.id)}" aria-pressed="${on}" ${busy(p)}>${on ? ICO.check : ""}${label}</button>`;
}
const planButton = (p) => `<button class="in" data-action="plan-it" data-id="${esc(p.id)}">Pick a time</button>`;
// The two answers on polls and events. Tapping your current answer clears it.
function answers(p, yes = "Going") {
  const no = (p.declined || []).includes(S.user.uid);
  return `<div class="ans"><button data-action="toggle-in" data-id="${esc(p.id)}" data-yes="1" aria-pressed="${isIn(p)}" ${busy(p)}>${isIn(p) ? ICO.check : ""}${yes}</button>
    <button class="no" data-action="decline" data-id="${esc(p.id)}" aria-pressed="${no}" ${busy(p)}>Can't</button></div>`;
}
function talkButton(n, what, action) {
  return `<button class="talk" ${action}>${ICO.wall}${n ? `${n} ${n === 1 ? what[0] : what[1]}` : what[2]}</button>`;
}
const photosButton = (p) => (PHOTOS_ON ? `<button class="small-btn" data-action="open-album" data-id="${esc(p.id)}">${ICO.cam}Photos</button>` : "");
function votesFor(p) {
  // Only count people who are still in.
  const votes = Object.fromEntries(Object.entries(p.votes || {}).filter(([u]) => p.interested.includes(u)));
  return p.options.map((o) => ({ ...o, who: meFirst(Object.keys(votes).filter((u) => votes[u].includes(o.id))), mine: (votes[S.user.uid] || []).includes(o.id) }));
}
const leader = (p) => votesFor(p).reduce((a, b) => (b.who.length > a.who.length ? b : a));
function voteRows(p, picking = false) {
  return `<div class="opts">${votesFor(p).map((o) => `<div class="opt-row"><button class="opt" data-action="vote" data-id="${esc(p.id)}" data-opt="${esc(o.id)}" aria-pressed="${o.mine}" ${busy(p)}>
      <span class="box">${o.mine ? ICO.check : ""}</span><b>${fmtDay(o.startAt)}<small>${fmtTime(o.startAt)}</small></b><span class="faces">${o.who.slice(0, 4).map((u) => face(u)).join("")}</span>${o.who.length > 4 ? `<small>${o.who.length}</small>` : ""}</button>
      ${picking ? `<button class="small-btn" data-action="lock" data-id="${esc(p.id)}" data-opt="${esc(o.id)}">Pick</button>` : ""}</div>`).join("")}</div>`;
}
function deleteButton(p, label) {
  const sure = S.confirmDelete === p.id;
  return `<button class="link-btn ${sure ? "danger" : ""}" data-action="delete" data-id="${esc(p.id)}">${sure ? "Tap again to confirm" : label}</button>`;
}

// What the looks use to fill in their cards (see looks.js).
const h = {
  esc, id: (p) => esc(p.id), me: () => S.user.uid, name: nameOf, canPlan,
  open: (p, inner) => `<button class="open" data-action="open" data-id="${esc(p.id)}">${inner}</button>`,
  pic: (p) => picture(picName(p)),
  left: spotsLeft,
  by: (p) => dots(esc(hostNames(p)), esc(whenText(p)), repeats(p) && repeatLabel(p), onlySome(p)),
  status: (p) => (spotsLeft(p) > 0 ? `${spotsLeft(p)} more and it's on` : `It's on. ${picks(p)} a time`),
  day: (p) => fmtDay(p.startAt),
  where: whereLine,
  repeat: (p) => (repeats(p) ? `<span class="rep">${ICO.loop}${repeatLabel(p)}</span>` : ""),
  plate: (p, cls) => { const d = new Date(p.startAt), part = (o) => d.toLocaleDateString(undefined, o);
    return `<span class="${cls}"><small>${part({ weekday: "short" })}</small><b>${d.getDate()}</b><small>${part({ month: "short" })}</small></span>`; },
  faceList(p, max) {
    const all = meFirst(goingNext(p)), shown = all.length > max ? all.slice(0, max - 1) : all;
    return [...shown.map((u) => face(u)), ...(all.length > max ? [`<i class="face more-faces">+${all.length - shown.length}</i>`] : [])];
  },
  faces: (p, max = 5) => `<span class="faces">${h.faceList(p, max).join("")}</span>`,
  // A co-host might not have said they're in yet, so that comes first.
  ideaButton: (p) => (canPlan(p) && isIn(p) ? planButton(p) : inButton(p)),
  signUp: (p) => `<button class="in" data-action="toggle-in" data-id="${esc(p.id)}" aria-pressed="${isIn(p)}" ${busy(p)}>${isIn(p) ? "You" : "I'm in"}</button>`,
  answers: (p) => (isOver(p) ? photosButton(p) : answers(p)),
  votes: (p) => voteRows(p),
  talk: (p) => talkButton(p.comments, ["comment", "comments", "Comment"], `data-action="talk" data-id="${esc(p.id)}"`),
  openAlbum: (a, inner) => `<button class="open" data-action="open-album" data-id="${esc(a.id)}" aria-label="Open the ${esc(a.title)} photos">${inner}</button>`,
  nice(a) {
    const on = a.nice.includes(S.user.uid);
    return `<button class="nice" data-action="nice" data-id="${esc(a.id)}" aria-pressed="${on}">This is nice<b>${a.nice.length}</b></button>`;
  },
  albumTalk: (a) => talkButton(a.comments, ["comment", "comments", "Comment"], `data-action="open-album" data-id="${esc(a.id)}" data-end="1"`)
};

// ── Ideas tab ───────────────────────────────────────────────
function ideasTab() {
  const L = LOOKS[look];
  const ideas = S.plans.filter((p) => p.status === "idea" && !isOver(p));
  const head = pageTitle(L.titles.ideas);
  if (!S.plansLoaded) return head + `<p class="empty">Loading…</p>`;
  return head + (ideas.length ? L.ideas(ideas.map((p) => L.idea(p, h)))
    : `<div class="empty"><h3>No ideas yet</h3><p>What sounds nice? Tap Post and see who's in.</p></div>`) + olderSection();
}
function olderSection() {
  if (!S.past?.ideasOpen) return `<button class="link-btn more" data-action="show-older">See older ideas</button>`;
  const older = olderIdeas();
  return `<h4 class="subhead">Older ideas</h4>` + older.map((p) => `
    <button class="line" data-action="open" data-id="${esc(p.id)}">${h.pic(p)}<span><b>${esc(p.title)}</b><small>${dots(esc(hostNames(p)), esc(whenText(p)), `${p.interested.length} in`)}</small></span>${ICO.go}</button>`).join("")
    + (!older.length && !S.past.loading ? `<p class="hint">No older ideas.</p>` : "") + morePastButton("idea");
}

// ── Events tab ──────────────────────────────────────────────
const hasDeclined = (p) => (p.declined || []).includes(S.user.uid);
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
// Every date of an event in the next two weeks. Repeating events show each one.
function datesBetween(p, from, to) {
  if (!repeats(p)) return p.startAt >= from && p.startAt < to ? [p.startAt] : [];
  const mySkips = p.skips?.[S.user.uid] || [];
  return upcoming(p, from, 15).filter((at) => at < to && !isCancelled(p, at) && !mySkips.includes(at));
}
// Starts today. Each event is a picture you can tap.
function twoWeeks() {
  const today = new Date(), start = (i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i).getTime();
  const all = S.plans.filter((p) => p.status === "scheduled" && !hasDeclined(p) && (repeats(p) ? !p.until : true))
    .flatMap((p) => datesBetween(p, start(0), start(14)).map((at) => ({ p, at }))).sort((a, b) => a.at - b.at);
  const days = Array.from({ length: 14 }, (_, i) => new Date(start(i)));
  return `<div class="cal">${days.slice(0, 7).map((d) => `<i>${d.toLocaleDateString(undefined, { weekday: "narrow" })}</i>`).join("")}${days.map((d, i) => {
    const on = all.filter((x) => sameDay(x.at, d));
    const n = i && d.getDate() === 1 ? `${d.toLocaleDateString(undefined, { month: "short" })} 1` : d.getDate();
    if (!on.length) return `<div class="${i ? "" : "td"}"><b>${n}</b></div>`;
    const go = on.length > 1 ? `data-action="day" data-at="${d.getTime()}"` : `data-action="open" data-id="${esc(on[0].p.id)}" data-at="${on[0].at}"`;
    return `<button class="${i ? "" : "td"}" ${go} aria-label="${fmtDay(d)}: ${on.map((x) => esc(x.p.title)).join(", ")}">${h.pic(on[0].p)}<b>${n}</b>${on.length > 1 ? `<u>+${on.length - 1}</u>` : ""}</button>`;
  }).join("")}</div>`;
}
function eventsTab() {
  const uid = S.user.uid, L = LOOKS[look];
  const current = S.plans.filter((p) => p.status === "polling" || (p.status === "scheduled" && !isOver(p)));
  const filters = {
    all: (p) => !hasDeclined(p),                       // going, or not answered yet
    going: (p) => p.interested.includes(uid),
    declined: hasDeclined
  };
  const shown = current.filter(filters[S.eventFilter]);
  const polls = shown.filter((p) => p.status === "polling");
  const coming = shown.filter((p) => p.status === "scheduled").sort((a, b) => a.startAt - b.startAt);
  let html = pageTitle("My next two weeks");
  if (!S.plansLoaded) return html + `<p class="empty">Loading…</p>`;
  html += twoWeeks();
  const nDeclined = current.filter(hasDeclined).length;
  html += `<div class="chips filters">${[["all", "All"], ["going", "I'm going"], ["declined", `Not going${nDeclined ? ` (${nDeclined})` : ""}`]]
    .map(([id, label]) => `<button data-action="filter" data-val="${id}" aria-pressed="${S.eventFilter === id}">${label}</button>`).join("")}</div>`;
  if (!shown.length) {
    html += S.eventFilter === "all"
      ? `<div class="empty"><h3>Nothing coming up</h3><p>Already have a plan? Tap Post and pick a date. Ideas also show up here once they have one.</p></div>`
      : `<p class="empty">${S.eventFilter === "going" ? "You haven't said you're going to anything yet." : "Nothing here. Events you turn down stay here until they're over, in case you change your mind."}</p>`;
  }
  // Dates that need votes come first until you've voted.
  const voted = (p) => !!p.votes?.[uid]?.length || hasDeclined(p);
  html += polls.filter((p) => !voted(p)).map((p) => L.poll(p, h)).join("") + coming.map((p) => L.event(p, h)).join("")
    + polls.filter(voted).map((p) => L.poll(p, h)).join("");
  if (S.eventFilter !== "all") return html;
  if (!S.past?.open) return html + `<button class="link-btn more" data-action="show-past">See past events</button>`;
  const past = pastPlans();
  html += `<h4 class="subhead">Past events</h4>` + past.map((p) => L.event(p, h)).join("");
  if (!past.length && !S.past.loading) html += `<p class="hint">No past events yet.</p>`;
  return html + morePastButton("scheduled");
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
  const head = pageTitle(LOOKS[look].titles.wall);
  const { posts = [], loaded, max } = S.wall || {};
  if (!loaded) return head + `<p class="empty">Loading…</p>`;
  if (!posts.length) {
    return head + `<div class="empty"><h3>Nothing here yet</h3><p>Say hi, ask a question, or share something with the club. Tap Post to start.</p></div>`;
  }
  return head + `<div class="wall0">${posts.map(wallCard).join("")}</div>`
    + (posts.length >= max ? `<button class="link-btn more" data-action="more-wall">See more</button>` : "");
}
const audienceTag = (w) => `<em class="aud">${w.audience === "everyone" ? ICO.all : ICO.pals}${w.audience === "everyone" ? "Everyone" : audienceText(w)}</em>`;
function wallCard(w, i) {
  const n = w.comments || 0, sure = S.confirmDelete === w.id;
  const reply = `data-action="talk-wall" data-post="${esc(w.id)}"`;
  return `<article class="wp k${i % 3}" data-post="${esc(w.id)}"><div class="av">${face(w.by)}</div>
    <div class="wb"><small><b>${esc(nameOf(w.by))}</b> · ${timeAgo(w.at)} ${audienceTag(w)}</small><p class="wt">${esc(w.text)}</p></div>
    <div class="wr">${n > 2 ? `<button class="link-btn" ${reply}>See all ${n} replies</button>` : ""}
      ${(w.latest || []).map((r) => `<p>${face(r.by)}<span><b>${esc(nameOf(r.by))}</b> ${esc(r.text)}${r.text.length >= 200 ? "…" : ""}</span></p>`).join("")}
      <div class="wall-btns"><button class="talk" ${reply}>${ICO.wall}Reply</button>
        ${w.by === S.user.uid ? `<button class="link-btn ${sure ? "danger" : ""}" data-action="delete-wall-post" data-post="${esc(w.id)}">${sure ? "Tap again to delete" : "Delete"}</button>` : ""}</div></div></article>`;
}
async function openWallPost(id) {
  let post;
  try { post = await api.getWallPost(id); } catch (e) { return toast(friendlyError(e)); }
  if (!post) return toast("That one isn't available any more.");
  closeAlbum();
  S.tab = "wall";
  if (!S.wall) watchWall();
  render();
  openTalk("wall", id, { post });
}

// ── Albums tab ──────────────────────────────────────────────
// Covers are fetched once per visit: up to three small photos and a count.
function loadCovers(plans) {
  const missing = plans.filter((p) => !S.covers.has(p.id));
  missing.forEach((p) => S.covers.set(p.id, { n: null, thumbs: [] }));
  if (missing.length) {
    Promise.all(missing.map(async (p) => {
      try { S.covers.set(p.id, await api.albumCover(p.id)); } catch (e) { /* the drawing stays as its cover */ }
    })).then(render);
  }
}
const albumDay = (p) => (repeats(p) ? repeatLabel(p) : new Date(p.startAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
function albumFrom(p) {
  const { n, thumbs } = S.covers.get(p.id) || { n: null, thumbs: [] };
  return {
    id: p.id, title: p.title, nice: p.nice || [], comments: p.albumComments || 0,
    covers: thumbs.length ? thumbs : [picName(p)],
    caption: dots(albumDay(p), n === null ? "" : n ? `${n} ${n === 1 ? "photo" : "photos"}` : "No photos yet")
  };
}
function albumsTab() {
  const L = LOOKS[look];
  let html = pageTitle(L.titles.albums);
  if (!PHOTOS_ON) return html + `<div class="empty"><h3>Albums are coming soon</h3></div>`;
  const list = [...S.plans.filter((p) => p.status === "scheduled" && started(p) && !isOver(p)), ...pastPlans()];
  loadCovers(list);
  if (!list.length && !S.past?.loading) {
    html += `<div class="empty"><h3>No albums yet</h3><p>Once an event starts, it gets a shared photo album for everyone who was invited.</p></div>`;
  }
  return html + L.albums(list.map((p) => L.album(albumFrom(p), h))) + morePastButton("scheduled");
}

function openAlbum(planId, plan = null) {
  closeAlbum();
  S.tab = "albums";
  S.album = { planId, plan, max: 60, photos: [], loaded: false, stop: null };
  S.album.unfollow = follow(planId);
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
  if (!S.album) return;
  S.album.stop?.();
  S.album.unfollow?.();
  S.covers.delete(S.album.planId);   // it may have new photos
  S.album = null;
}
function albumView() {
  const { planId, photos, loaded, max } = S.album;
  const p = findPlan(planId);
  const head = (inner) => `<div class="full"><div class="fh"><button data-action="close-album" aria-label="Back to albums">${ICO.back}</button>${inner}</div>`;
  if (!p) return head("") + `<p class="empty">This event isn't available any more.</p></div>`;
  const up = S.upload, nice = p.nice || [], n = p.albumComments || 0;
  const likes = nice.length ? `${esc(namesText(meFirst(nice)))} ${nice.length === 1 && nice[0] !== S.user.uid ? "likes" : "like"} this album.` : "";
  return head(`<div><h3>${esc(p.title)}</h3><small>${dots(albumDay(p), onlySome(p))}</small></div>
      <button class="addp" data-action="add-photos" ${up ? "disabled" : ""}>${up ? `Adding ${up.done + 1} of ${up.total}…` : `${ICO.plus}Photos`}</button>`) + `
    <div class="fs">${isHost(p) ? `<div class="came">${cameButton(p)}</div>` : ""}${!loaded ? `<p class="empty">Loading…</p>` : photos.length
      ? `<div class="grid">${photos.map((x, i) => `<button data-action="view-photo" data-photo="${esc(x.id)}"
          aria-label="Photo ${i + 1}, by ${esc(nameOf(x.by))}"><img class="sc" src="${esc(x.thumb)}" alt=""></button>`).join("")}</div>
        ${photos.length >= max ? `<button class="link-btn more" data-action="more-photos">See more</button>` : ""}`
      : `<div class="empty"><h3>No photos yet</h3><p>Add the first one. Everyone who was invited can see them.</p></div>`}
      <div class="likes"><button class="nice" data-action="nice" data-id="${esc(p.id)}" aria-pressed="${nice.includes(S.user.uid)}">This is nice<b>${nice.length}</b></button><p class="st">${likes}</p></div>
      <div class="cm" id="album-comments"><h4>Comments</h4>${n > 2 ? `<button class="link-btn" data-action="talk-album" data-id="${esc(p.id)}">See all ${n} comments</button>` : ""}
        ${(p.albumLatest || []).map((r) => `<p class="cr">${face(r.by)}<span><b>${esc(nameOf(r.by))}</b>${esc(r.text)}${r.text.length >= 200 ? "…" : ""}</span></p>`).join("")}
        <button class="fake-box" data-action="talk-album" data-id="${esc(p.id)}">${n ? "Reply or add a comment" : "Add a comment"}</button></div>
      <p class="hint">Copies are shrunk for sharing, so keep your originals.</p></div></div>`;
}

// Shrink a photo for the phone. This also strips its location data.
async function readPhoto(original) {
  const url = URL.createObjectURL(original);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) { throw Object.assign(new Error("photo-unreadable"), { code: "photo-unreadable" }); }
    return (maxSide) => {
      const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    };
  } finally { URL.revokeObjectURL(url); }
}
// A small photo that fits inside a saved post, as text.
function smallPhoto(canvas, maxLength) {
  let text;
  for (let q = 0.72; q > 0.1; q -= 0.12) {
    text = canvas.toDataURL("image/jpeg", q);
    if (text.length < maxLength) break;
  }
  return text;
}
async function shrinkPhoto(original) {
  const draw = await readPhoto(original), big = draw(1600);
  let file;
  for (let q = 0.8; q > 0.2; q -= 0.15) {
    file = await new Promise((r) => big.toBlob(r, "image/jpeg", q));
    if (file.size < 700 * 1024) break;
  }
  return { file, thumb: smallPhoto(draw(320), 38000) };
}
async function coverPhoto(original) {
  const draw = await readPhoto(original);
  for (const side of [720, 480, 320]) {
    const text = smallPhoto(draw(side), 88000);
    if (text.length < 88000) return text;
  }
  throw Object.assign(new Error("photo-unreadable"), { code: "photo-unreadable" });
}

// Kept outside the page so a redraw can't lose the picker while it's open.
function filePicker(multiple, onFiles) {
  const input = document.createElement("input");
  input.type = "file"; input.accept = "image/*"; input.multiple = multiple; input.hidden = true;
  document.body.appendChild(input);
  input.addEventListener("change", () => {
    const files = [...input.files];
    input.value = "";
    if (files.length) onFiles(files);
  });
  return input;
}
const picker = filePicker(true, async (files) => {
  if (!S.album || S.upload) return;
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
  else toast(added === 1 ? "Photo added" : `${added} photos added`);
});
// The picture on an idea or event
const coverPicker = filePicker(false, async ([original]) => {
  const d = openDraft();
  try { d.pic = d.own = await coverPhoto(original); } catch (e) { return toast(friendlyError(e)); }
  if (sheet.open && ["post", "event", "idea"].includes(sheetKind)) rerenderSheet();
});

// Full-screen photos: swipe, or use the arrows.
const viewer = document.createElement("dialog");
viewer.className = "viewer";
document.body.appendChild(viewer);
let viewing = null;   // { planId, photos, i }
function viewPhoto(id) {
  const { planId, photos } = S.album;
  viewing = { planId, photos: [...photos], i: Math.max(0, photos.findIndex((x) => x.id === id)) };
  drawViewer();
}
function drawViewer() {
  const { photos, i } = viewing;
  viewer.innerHTML = `
    <div class="fh"><button data-view="close" aria-label="Back to the album">${ICO.back}</button><div><h3 id="view-by"></h3><small id="view-n"></small></div>
      <button class="link-btn" data-view="delete" id="view-delete">Delete</button></div>
    <div class="slides">${photos.map((x) => `<figure><div><img class="sc" src="${esc(x.thumb)}" alt="Photo by ${esc(nameOf(x.by))}"></div></figure>`).join("")}</div>
    <div class="pv"><button data-view="go" data-by="-1" aria-label="Previous photo">${ICO.back}</button><button data-view="go" data-by="1" aria-label="Next photo">${ICO.go}</button></div>`;
  if (!viewer.open) viewer.showModal();
  const slides = viewer.querySelector(".slides");
  slides.scrollLeft = i * slides.clientWidth;
  slides.addEventListener("scroll", () => {
    const now = Math.round(slides.scrollLeft / slides.clientWidth);
    if (viewing && now !== viewing.i && viewing.photos[now]) { viewing.i = now; showSlide(); }
  });
  showSlide();
}
async function showSlide() {
  const { planId, photos, i } = viewing;
  const x = photos[i], del = viewer.querySelector("#view-delete");
  viewer.querySelector("#view-by").textContent = x.by === S.user.uid ? "Added by you" : `Added by ${nameOf(x.by)}`;
  viewer.querySelector("#view-n").textContent = `${i + 1} of ${photos.length}`;
  const canDelete = x.by === S.user.uid || findPlan(planId)?.createdBy === S.user.uid;
  del.dataset.view = canDelete ? "delete" : "report";
  del.textContent = canDelete ? "Delete" : reportWord(); delete del.dataset.sure;
  // Swap the small preview for the full photo, for this one and its neighbors.
  for (const k of [i, i + 1, i - 1]) {
    const photo = photos[k], img = viewer.querySelectorAll(".slides img")[k];
    if (!photo || !img || img.dataset.full) continue;
    img.dataset.full = "1";
    try { img.src = photo.fullUrl ||= await api.photoUrl(planId, photo.id); }
    catch (e) { delete img.dataset.full; if (k === i) toast(friendlyError(e)); }
  }
}
viewer.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-view]");
  if (!el) return;
  if (el.dataset.view === "close") return viewer.close();
  if (el.dataset.view === "go") {
    const s = viewer.querySelector(".slides");
    return s.scrollBy({ left: Number(el.dataset.by) * s.clientWidth, behavior: "smooth" });
  }
  if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = "Tap again"; return; }
  if (el.dataset.view === "report") {
    const x = viewing.photos[viewing.i];
    delete el.dataset.sure; el.textContent = reportWord();
    await report({ kind: "photo", post: viewing.planId, item: x.id, by: x.by, thumb: x.thumb });
    return viewer.close();
  }
  el.disabled = true;
  try { await api.deletePhoto(viewing.planId, viewing.photos[viewing.i].id); viewer.close(); toast("Photo deleted"); }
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
  const go = (action, label) => `<button class="link-btn strong" data-action="${action}">${label}</button>`;
  const msg = IOS
    ? `Add <b>This Is Nice</b> to your home screen. ${go("install-guide", "Show me how")}`
    : S.installPrompt
      ? `Add <b>This Is Nice</b> to your home screen. ${go("install", "Install")}`
      : `Add <b>This Is Nice</b> to your home screen: open the browser menu <b>⋮</b>, then <b>Add to Home screen</b> or <b>Install app</b>.`;
  return `<div class="install-tip">${ICO.plus}<p>${msg}</p>
    <button data-action="hide-tip" aria-label="Dismiss">${ICO.x}</button></div>`;
}

// ── Sheets (everything that opens from the bottom) ──────────
const sheet = document.createElement("dialog");
sheet.className = "dlg";
document.body.appendChild(sheet);
let sheetKind = null;     // a key of SHEETS, below
let wallDraft = "";       // for the "post on the wall" sheet
let planDraft = null;     // for the "pick a time" sheet
let reviveDraft = null;   // for the "bring it back" sheet
let eventDraft = null;    // for the "edit event" sheet
let ideaDraft = null;     // for the "edit idea" sheet
let hostsDraft = null;    // for the "co-hosts" sheet
let cameDraft = null;     // for the "who else came?" sheet
// What the open sheet is filling in.
const openDraft = () => ({ event: eventDraft, idea: ideaDraft, revive: reviveDraft, hosts: hostsDraft, came: cameDraft })[sheetKind] || S.draft;
let dayShown = 0;         // for the list of one day's events

const closeButton = `<button type="button" class="cl" data-sheet="close" aria-label="Close">${ICO.x}</button>`;
const sheetHead = (title) => `${closeButton}<h3>${title}</h3>`;
// A row of choices. name: which data-sheet action they do.
const choices = (name, list, chosen) => `<div class="chips">${list.map(([v, label]) =>
  `<button type="button" data-sheet="${name}" data-val="${esc(v)}" aria-pressed="${v === chosen}">${label}</button>`).join("")}</div>`;
const lengthField = (d) => `<label class="field"><span>How long?</span><select class="input" name="duration">${LENGTHS.map(([v, l]) =>
  `<option value="${v}" ${d.durationMins === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;

// "Who's invited?" picker, shared by new posts and editing.
function audienceField(d) {
  const others = otherMembers();
  const picking = d.audience === "people";
  const invited = new Set([...d.hosts, ...d.picked]);
  return `<div class="field"><span>Who's invited?</span>
        ${choices("audience", [["everyone", "Everyone"], ["people", "Choose people"]], d.audience)}
        ${picking ? `
          <div class="picker">
            ${S.groups.length ? `<p class="mini-label">Your groups</p>
              <div class="chips">${S.groups.map((g) => {
                const all = g.memberIds.length && g.memberIds.every((u) => u === S.user.uid || invited.has(u));
                return `<button type="button" data-sheet="group" data-val="${esc(g.id)}" aria-pressed="${all}">${ICO.pals}${esc(g.name)}</button>`;
              }).join("")}</div>` : ""}
            <p class="mini-label">People <small>(${invited.size} picked)</small></p>
            <div class="chips people">${others.map((m) =>
              `<button type="button" data-sheet="person" data-val="${esc(m.uid)}" aria-pressed="${invited.has(m.uid)}" ${d.hosts.has(m.uid) ? "disabled" : ""}>
                ${face(m.uid)}${esc(m.name)}</button>`).join("") || `<p class="hint">No one else has joined yet.</p>`}</div>
            ${others.some((m) => d.hosts.has(m.uid)) ? `<p class="hint">Whoever is hosting is always invited.</p>` : ""}
            ${d.picked.size ? `<div class="save-group">
              <input class="input" id="group-name" maxlength="40" aria-label="Name for this group" placeholder="Name this list, e.g. Hiking crew">
              <button type="button" class="small-btn" data-sheet="save-group">Save as group</button></div>
              <p class="hint">Groups are private. Only you can see them.</p>` : ""}
          </div>` : `<p class="hint">Everyone in the club now. If someone joins later, you can add them.</p>`}
      </div>`;
}

// Who helps run it, shared by new posts and the co-hosts sheet.
const MAX_HOSTS = 10;   // also enforced in firestore.rules
const hostField = (d, label = "") => `<div class="field">${label && `<span>${label}</span>`}
        <div class="chips people">${otherMembers().map((m) => `<button type="button" data-sheet="host" data-val="${esc(m.uid)}" aria-pressed="${d.hosts.has(m.uid)}">
          ${face(m.uid)}${esc(m.name)}</button>`).join("") || `<p class="hint">No one else has joined yet.</p>`}</div>
        <p class="hint">Co-hosts can edit it, pick the time and invite people. Only you can delete it.</p></div>`;
function renderHostsSheet() {
  const p = findPlan(hostsDraft.planId);
  if (!p) return sheet.close();
  const added = [...hostsDraft.hosts].filter((u) => !p.visibleTo.includes(u));
  sheet.innerHTML = `
    <form class="sheet" id="hosts-form" novalidate>
      ${sheetHead("Co-hosts")}
      <p class="hint">for <b>${esc(p.title)}</b></p>
      ${hostField(hostsDraft)}
      ${added.length ? `<p class="hint"><b>${esc(namesText(added))}</b> will be invited too.</p>` : ""}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Save</button>
    </form>`;
}

// Someone showed up who wasn't invited: once an event has started, a host can
// add them so they can see it and its photo album.
const cameButton = (p) => (p.status === "scheduled" && started(p) && isHost(p)
  ? `<button class="small-btn" data-action="who-came" data-id="${esc(p.id)}">${ICO.plus}Add someone who came</button>` : "");
function renderCameSheet() {
  // The event may be an old one that's only open because of a link, so keep a copy.
  const { planId, plan, picked } = cameDraft, p = findPlan(planId) || plan, missing = notInvited(p);
  sheet.innerHTML = `
    <form class="sheet" id="came-form" novalidate>
      ${sheetHead("Who else came?")}
      <p class="hint">${missing.length ? `They'll be able to see <b>${esc(p.title)}</b>${PHOTOS_ON ? ", and see and add photos in its album" : ""}.` : `Everyone in the club can already see <b>${esc(p.title)}</b>${PHOTOS_ON ? " and its photos" : ""}.`}</p>
      ${missing.length ? `<div class="field"><div class="chips people">${missing.map((m) =>
        `<button type="button" data-sheet="person" data-val="${esc(m.uid)}" aria-pressed="${picked.has(m.uid)}">${face(m.uid)}${esc(m.name)}</button>`).join("")}</div>
        <p class="hint">Don't see someone? If they were invited, they already have it, even if they said they couldn't come.</p></div>` : ""}
      <p class="hint">Someone who isn't in the club has to join first. Then you can add them here. ${isOwner() ? `<button type="button" class="link-btn" data-sheet="people">Invite them to the club</button>` : ""}</p>
      <p class="error" id="sheet-error" hidden></p>
      ${missing.length ? `<button class="btn" type="submit">${picked.size ? `Add ${esc(listText([...picked].map(nameOf)))}` : "Add"}</button>` : ""}
    </form>`;
}

// Every month: on the same weekday (the usual), or on the same date.
function monthlyChoice(d) {
  const first = d.value || (d.dated && d.date ? `${d.date}T12:00` : "");
  const label = (repeat, example) => (first ? repeatLabel({ repeat, startAt: new Date(first).getTime() }) : example);
  return `<p class="mini-label">Repeats on</p>${choices("repeat",
    [["monthly", label("monthly", "The same weekday, like the second Friday")], ["monthlydate", label("monthlydate", "The same date, like the 15th")]], d.repeat)}`;
}
// "Does it repeat?" picker, shared by new posts and editing.
function repeatField(d, hint) {
  return `<div class="field"><span>Does it repeat?</span>
        ${choices("repeat", REPEAT_OPTIONS, d.repeat === "monthlydate" ? "monthly" : d.repeat)}
        ${d.repeat.startsWith("monthly") ? monthlyChoice(d) : ""}
        ${d.repeat !== "none" ? `<p class="hint">${hint}</p>` : ""}</div>`;
}
// The picture on the card: a drawing, or the person's own photo.
function pictureField(d) {
  const chosen = picName(d);
  return `<div class="field"><span>Picture</span><div class="pics"><button type="button" class="own" data-sheet="own-pic">${ICO.cam}Your photo</button>
    ${[...(d.own ? [d.own] : []), ...Object.keys(SC)].map((s) => `<button type="button" data-sheet="${s === d.own ? "pic-own" : "pic"}" data-val="${s === d.own ? "" : s}" aria-label="Picture: ${s === d.own ? "your photo" : s}" aria-pressed="${s === chosen}">${picture(s)}</button>`).join("")}</div></div>`;
}

// "When?" picker for ideas being edited or brought back.
function whenField(d) {
  return `<div class="field"><span>When?</span>
        <div class="chips">${WHEN_OPTIONS.map((w) =>
          `<button type="button" data-sheet="when" data-val="${w}" aria-pressed="${!d.dated && d.when === w}">${w}</button>`).join("")}
          <button type="button" data-sheet="dated" aria-pressed="${d.dated}">A certain date</button></div>
        ${d.dated ? `<div class="pair">
            <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${esc(d.date)}"></label>
            <label class="field"><span>Time <small>(optional)</small></span><input class="input" type="time" name="time" value="${esc(d.time)}"></label>
          </div>
          <p class="hint">It stays an idea until you schedule it.</p>` : ""}</div>`;
}
const savedWhen = (d) => (d.dated ? d.date + (d.time ? `T${d.time}` : "") : d.when);
// The chosen "when" as it's saved, or an error message.
function readWhen(d) {
  if (d.dated && !d.date) return { error: "Pick a date, or choose a rough time instead." };
  const when = savedWhen(d);
  if (!when) return { error: "Choose a new time for it." };
  if (d.dated && ideaDate(when).ms < Date.now()) return { error: "That date is in the past." };
  return { when, activeUntil: periodEnd(when, Date.now()) };
}

// "How many people?" picker, shared by new ideas and editing.
const needField = (d) => `<div class="field"><span>How many people make it happen? <small>(including you)</small></span>${choices("need", [2, 3, 4, 5, 6, 8, 10].map((n) => [n, n]), d.minPeople)}</div>`;

// Bring back an idea whose time passed
function renderReviveSheet() {
  sheet.innerHTML = `
    <form class="sheet" id="revive-form" novalidate>
      ${sheetHead("Bring it back")}
      <p class="hint"><b>${esc(reviveDraft.title)}</b> goes back on the Ideas list with a new time. Everyone who was in stays in.</p>
      ${whenField(reviveDraft)}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Bring it back</button>
    </form>`;
}

// Post anything: an idea with a rough time, an event with a date, or dates to vote on.
const isoDay = (ms) => localInputValue(ms).slice(0, 10);
function renderPostSheet() {
  const d = S.draft, vote = d.when === VOTE, idea = !vote && !(d.dated && d.sure);
  const extra = (id, label, used) => `<button type="button" data-sheet="show" data-val="${id}" aria-expanded="${!!d.show[id]}" class="${used ? "has" : ""}">${used ? ICO.check : ICO.plus}${label}</button>`;
  const today = isoDay(Date.now());
  sheet.innerHTML = `
    <form class="sheet" id="post-form" novalidate>
      ${sheetHead("What sounds nice?")}
      <input class="input big" name="title" maxlength="100" aria-label="Your idea" placeholder="Soup and a puzzle" value="${esc(d.title)}">
      <div class="field"><span>When?</span>${choices("post-when", [...WHEN_OPTIONS, PICK, VOTE].map((w) => [w, w]), d.when)}</div>
      ${d.dated ? `<div class="pair">
          <label class="field"><span>Date</span><input class="input" type="date" name="date" min="${today}" value="${esc(d.date)}"></label>
          <label class="field"><span>Time ${d.sure ? "" : "<small>(optional)</small>"}</span><input class="input" type="time" name="time" value="${esc(d.time)}"></label></div>
        ${choices("sure", [["yes", "It's happening"], ["no", "Only if people are in"]], d.sure ? "yes" : "no")}` : ""}
      ${vote ? `<p class="hint">Friends tap the days that work, then you pick one.</p>
        <div class="pair">${d.dates.map((v, i) => `<label class="field"><span class="vh">Date ${i + 1}</span><input class="input" type="date" name="vote-date" data-i="${i}" min="${today}" value="${esc(v)}"></label>`).join("")}</div>
        ${d.dates.length < 6 ? `<button type="button" class="add" data-sheet="add-date">${ICO.plus}Another date</button>` : ""}
        <label class="field"><span>What time?</span><input class="input" type="time" name="time" value="${esc(d.time)}"></label>` : ""}
      ${idea ? "" : lengthField(d)}
      ${idea ? needField(d) : ""}
      ${audienceField(d)}
      <div class="field"><span>Add if you like</span><div class="chips exs">${extra("pic", "Picture", d.pic)}${extra("place", "Place", d.location)}${extra("details", "Details", d.details)}${vote ? "" : extra("repeat", "Repeat", d.repeat !== "none")}${extra("hosts", "Co-hosts", d.hosts.size)}</div></div>
      ${d.show.pic ? pictureField(d) : ""}
      ${d.show.place ? `<label class="field"><span>Place</span><input class="input" name="location" maxlength="120" placeholder="Where?" value="${esc(d.location)}"></label>` : ""}
      ${d.show.details ? `<label class="field"><span>Details</span><textarea class="input" name="details" rows="3" maxlength="1000" placeholder="What should people know?">${esc(d.details)}</textarea></label>` : ""}
      ${d.show.repeat && !vote ? repeatField(d, idea ? "“I'm in” will mean someone can come regularly." : "People answer once for the whole series and can skip single dates.") : ""}
      ${d.show.hosts ? hostField(d, "Co-hosts") : ""}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Post it</button>
    </form>`;
}
async function sendPost(btn) {
  const d = S.draft, uid = S.user.uid, title = d.title.trim(), vote = d.when === VOTE;
  if (!title) return sheetError("Give it a name first.");
  if (d.audience === "people" && !d.picked.size && !d.hosts.size) return sheetError("Pick at least one person, or choose Everyone.");
  const post = {
    title, details: d.details.trim(), location: d.location.trim(), pic: picName(d),
    audience: d.audience, visibleTo: visibleFor(d), hosts: [...d.hosts]
  };
  let send, tab = "events", done;
  if (vote) {
    const dates = [...new Set(d.dates.filter(Boolean))].sort();
    if (dates.length < 2) return sheetError("Add at least two different dates.");
    if (!d.time) return sheetError("Add a time. You can change it later.");
    const options = dates.map((day, i) => ({ id: `o${i + 1}`, startAt: new Date(`${day}T${d.time}`).getTime() }));
    if (options[0].startAt < Date.now()) return sheetError("One of those dates is in the past.");
    send = () => api.createPoll(uid, { ...post, options, durationMins: d.durationMins });
    done = "Posted. Friends can vote now.";
  } else if (d.dated && d.sure) {
    if (!d.date) return sheetError("Pick a date first.");
    if (!d.time) return sheetError("Add a start time.");
    const startAt = new Date(`${d.date}T${d.time}`).getTime();
    if (startAt < Date.now()) return sheetError("That time is in the past.");
    send = () => api.createEvent(uid, { ...post, startAt, durationMins: d.durationMins, repeat: d.repeat });
    done = "Event posted";
  } else {
    const { when, activeUntil, error } = readWhen(d);
    if (error) return sheetError(error);
    send = () => api.createPlan(uid, { ...post, when, activeUntil, minPeople: d.minPeople, repeat: d.repeat });
    tab = "ideas"; done = "Idea posted";
  }
  btn.disabled = true;
  try {
    await send();
    S.draft = freshDraft();
    S.tab = tab;
    if (tab === "events") S.eventFilter = "all";
    sheet.close(); render(); window.scrollTo(0, 0);
    toast(done);
  } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
}

// Edit an event you host
function localInputValue(ms) {
  const d = new Date(ms), two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}
function eventDraftFrom(p) {
  const value = localInputValue(p.startAt);
  return { ...editDraftFrom(p), value, originalValue: value, startAt: p.firstAt ?? p.startAt, durationMins: p.durationMins || 120 };
}
// The parts that editing an event and editing an idea share.
function editDraftFrom(p) {
  const pic = picName(p), repeat = repeats(p) ? p.repeat : "none";
  return {
    planId: p.id, title: p.title, details: p.details || "", location: p.location || "",
    repeat, originalRepeat: repeat, audience: p.audience,
    pic, own: Object.hasOwn(SC, pic) ? "" : pic,
    // The other people hosting it. They stay invited.
    hosts: new Set([p.createdBy, ...(p.hosts || [])].filter((u) => u !== S.user.uid)),
    // Start from who's invited now, or who's going if it was open to everyone.
    picked: new Set((p.audience === "people" ? p.visibleTo : p.interested).filter((u) => u !== S.user.uid && S.members[u]))
  };
}
// People who said they're going but wouldn't be invited any more after this edit.
function droppedBy(d, p) {
  if (!p || d.audience === "everyone") return [];
  return p.interested.filter((u) => u !== S.user.uid && !d.hosts.has(u) && !d.picked.has(u));
}
function renderEventSheet() {
  const d = eventDraft;
  const p = S.plans.find((x) => x.id === d.planId);
  if (!p) return sheet.close();
  const dropped = droppedBy(d, p);
  const label = d.value ? repeatLabel({ repeat: d.repeat, startAt: new Date(d.value).getTime() }) : "";
  sheet.innerHTML = `
    <form class="sheet" id="event-form" novalidate>
      ${sheetHead("Edit event")}
      <label class="field"><span>What's happening?</span>
        <input class="input" name="title" maxlength="100" value="${esc(d.title)}" required></label>
      <label class="field"><span>When?</span>
        <input class="input" type="datetime-local" name="start" value="${esc(d.value)}" required></label>
      <p class="hint">If you change the time, anyone who already added this to their calendar will need to add it again.</p>
      ${lengthField(d)}
      ${repeatField(d, `${label ? `${label}. ` : ""}Changes apply to every date from here on.`)}
      <label class="field"><span>Place</span>
        <input class="input" name="location" maxlength="120" placeholder="Where?" value="${esc(d.location)}"></label>
      <label class="field"><span>Details</span>
        <textarea class="input" name="details" rows="3" maxlength="1000" placeholder="What should people know?">${esc(d.details)}</textarea></label>
      ${pictureField(d)}
      ${audienceField(d)}
      ${dropped.length ? `<p class="hint"><b>${esc(namesText(dropped))}</b> said they're going but won't be invited any more. The event will disappear for them.</p>` : ""}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Save changes</button>
    </form>`;
}

// Edit an idea you host
function ideaDraftFrom(p) {
  const picked = ideaDate(p.when);
  return { ...editDraftFrom(p), minPeople: p.minPeople, when: picked ? "" : p.when, originalWhen: p.when,
    dated: !!picked, date: picked?.date || "", time: picked?.time || "" };
}
function renderIdeaSheet() {
  const d = ideaDraft, p = S.plans.find((x) => x.id === d.planId);
  if (p?.status !== "idea") return sheet.close();
  const dropped = droppedBy(d, p), others = p.interested.filter((u) => u !== S.user.uid && !dropped.includes(u));
  sheet.innerHTML = `
    <form class="sheet" id="idea-form" novalidate>
      ${sheetHead("Edit idea")}
      <label class="field"><span>What sounds nice?</span>
        <input class="input" name="title" maxlength="100" value="${esc(d.title)}" required></label>
      ${needField(d)}
      <label class="field"><span>Details</span>
        <textarea class="input" name="details" rows="3" maxlength="1000" placeholder="What should people know?">${esc(d.details)}</textarea></label>
      ${whenField(d)}
      <label class="field"><span>Place</span>
        <input class="input" name="location" maxlength="120" placeholder="Where?" value="${esc(d.location)}"></label>
      ${repeatField(d, "“I'm in” will mean someone can come regularly.")}
      ${pictureField(d)}
      ${audienceField(d)}
      ${dropped.length ? `<p class="hint"><b>${esc(namesText(dropped))}</b> said they're in but won't be invited any more. The idea will disappear for them.</p>` : ""}
      ${NOTIFY_ON && others.length ? `<p class="hint"><b>${esc(namesText(others))}</b> already said yes, so we'll let them know what changed.</p>` : ""}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Save changes</button>
    </form>`;
}
async function saveIdea(btn) {
  const d = ideaDraft, p = S.plans.find((x) => x.id === d.planId), title = d.title.trim();
  if (p?.status !== "idea") return sheet.close();
  if (!title) return sheetError("Give it a name first.");
  if (d.audience === "people" && !d.picked.size && !d.hosts.size) return sheetError("Pick at least one person, or choose Everyone.");
  // Leaving "This weekend" alone keeps the weekend it was posted for.
  let time = {};
  if (savedWhen(d) !== d.originalWhen) {
    const { error, ...changed } = readWhen(d);
    if (error) return sheetError(error);
    time = changed;
  }
  const data = {
    title, details: d.details.trim(), location: d.location.trim(), minPeople: d.minPeople, pic: picName(d), ...time,
    audience: d.audience, visibleTo: visibleFor(d, p)
  };
  if (d.repeat !== d.originalRepeat) data.repeat = d.repeat;
  btn.disabled = true;
  try {
    await api.editIdea(d.planId, data, droppedBy(d, p));
    sheet.close();
    toast("Idea updated");
  } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
}

// Pick a time (hosts only)
function blankOption() { return { id: "o" + Math.random().toString(36).slice(2, 8), value: "" }; }
function renderPlanSheet() {
  const p = findPlan(planDraft.planId);
  if (!p) return sheet.close();
  const filled = planDraft.options.filter((o) => o.value).length;
  sheet.innerHTML = `
    <form class="sheet" id="plan-form" novalidate>
      ${sheetHead("Pick a time")}
      <p class="hint">for <b>${esc(p.title)}</b>. Add one time to schedule it now, or a few to let people vote.</p>
      ${repeats(p) ? `<p class="hint">This repeats ${{ weekly: "every week", biweekly: "every 2 weeks", monthly: "every month on the same weekday", monthlydate: "every month on the same date" }[p.repeat]}, starting with the time you pick.</p>` : ""}
      ${planDraft.checkTime ? `<p class="hint">Your idea had a date but no time, so this starts at noon. <b>Set the right time below.</b></p>` : ""}
      <div class="field"><span>Time options</span>
        ${planDraft.options.map((o, i) => `
          <div class="time-row">
            <input class="input" type="datetime-local" data-opt="${o.id}" value="${esc(o.value)}" aria-label="Option ${i + 1}">
            ${planDraft.options.length > 1 ? `<button type="button" class="x" data-sheet="remove-opt" data-val="${o.id}" aria-label="Remove">${ICO.x}</button>` : ""}
          </div>`).join("")}
        ${planDraft.options.length < 5 ? `<button type="button" class="add" data-sheet="add-opt">${ICO.plus}Another option</button>` : ""}
      </div>
      <label class="field"><span>Place</span>
        <input class="input" name="location" maxlength="120" placeholder="Where?" value="${esc(planDraft.location)}"></label>
      ${lengthField(planDraft)}
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">${filled > 1 ? `Send a poll with ${filled} times` : "Schedule it"}</button>
    </form>`;
}

function renderLooksSheet() {
  sheet.innerHTML = `
    <div class="sheet">
      ${sheetHead("Choose your look")}
      <p class="hint">This only changes your app. Your friends see the same plans and photos in the look they chose.</p>
      ${Object.entries(LOOKS).map(([id, l]) => `<button type="button" class="lk" data-sheet="set-look" data-val="${id}" aria-pressed="${id === look}"><span class="mk">${appIcon(id)}</span>
        <span><b>${l.name}</b><small>${l.tag}</small></span><span class="sws">${l.swatch.map((c) => `<i style="background:${c}"></i>`).join("")}</span></button>`).join("")}
    </div>`;
}

// ── Running the club: joining, inviting, removing, reports ───
const isOwner = () => S.owners.includes(S.user?.uid);
async function watchPeople(uid) {
  let owners;
  try { owners = await api.getOwners(); } catch (e) { return; }
  if (S.user?.uid !== uid || !S.member) return;
  S.owners = owners;
  if (!isOwner()) return;
  unwatch.push(api.watchPeople((people) => { S.people = people; render(); drawPeople(); }, (e) => toast(friendlyError(e))));
}
// The same thing can be reported by several people. Show it once.
function reportsByThing() {
  const things = new Map();
  (S.people?.reports || []).forEach((r) => {
    const key = `${r.kind}:${r.item}`;
    if (!things.has(key)) things.set(key, { ...r, ids: [], from: [] });
    things.get(key).ids.push(r.id);
    things.get(key).from.push(r.from);
  });
  return [...things.values()];
}
const toDo = () => (S.people?.requests.length || 0) + reportsByThing().length;
function doorTip() {
  if (!toDo()) return "";
  const { requests } = S.people, reports = reportsByThing().length;
  const words = dots(requests.length && (requests.length === 1 ? `<b>${esc(requests[0].name)}</b> wants to join` : `<b>${requests.length} people</b> want to join`),
    reports && `<b>${reports} ${reports === 1 ? "report" : "reports"}</b> to look at`);
  return `<div class="install-tip">${ICO.all}<p>${words}. <button class="link-btn strong" data-action="people">Take a look</button></p></div>`;
}

// For most people this tells the owner. The owner can take things down right away.
const reportWord = (sure) => (isOwner() ? (sure ? "Tap again to remove" : "Remove") : (sure ? "Tap again to report" : "Report"));
async function report(what) {
  try {
    await api.report(S.user.uid, what, isOwner());
    toast(isOwner() ? "Removed. It takes a few seconds to disappear." : "Reported. Only whoever runs the club can see that.");
    return true;
  } catch (e) {
    toast(String(e?.code).includes("permission-denied") ? "You already reported this, or it's gone now." : friendlyError(e));
    return false;
  }
}

// Personal invites: a link that works once, sent from your own phone's
// messages. Phone numbers aren't saved anywhere.
const showCode = (code) => `${code.slice(0, 5)}-${code.slice(5)}`;
function newCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // no 0, 1, I or O, which look alike
  return [...crypto.getRandomValues(new Uint8Array(10))].map((n) => letters[n % 32]).join("");
}
const inviteText = ({ id, name }) => `Hey ${name}! Join our group app, This Is Nice: ${location.origin}${location.pathname}?join=${id} The link is just for you and works once.`;
function openMessages(phone, invite) {
  const a = document.createElement("a");
  a.href = `sms:${phone.replace(/[^\d+]/g, "")}${IOS ? "&" : "?"}body=${encodeURIComponent(inviteText(invite))}`;
  a.click();
}
let inviteDraft = { name: "", phone: "" };
let removing = null;   // "person or report" waiting for a second tap
async function copyInvite(invite) {
  try { await navigator.clipboard.writeText(inviteText(invite)); toast("Copied. Paste it to them anywhere."); }
  catch (e) { toast(`Couldn't copy. Their code is ${showCode(invite.id)}.`); }
}
async function sendInvite(copy) {
  const name = inviteDraft.name.trim(), phone = inviteDraft.phone;
  if (!name) return sheetError("Who's it for? Add a name first.");
  const invite = { id: newCode(), name };
  const buttons = sheet.querySelectorAll("#invite button");
  buttons.forEach((b) => { b.disabled = true; });
  try {
    // Saved before the text goes out, so the link works by the time they tap it.
    await api.createInvite(S.user.uid, invite.id, name);
    inviteDraft = { name: "", phone: "" };
    if (sheetKind === "people" && sheet.open) rerenderSheet();
    if (copy) await copyInvite(invite); else openMessages(phone, invite);
  } catch (e) { sheetError(friendlyError(e)); buttons.forEach((b) => { b.disabled = false; }); }
}

let suggestDraft = "";
function renderSuggestSheet() {
  sheet.innerHTML = `
    <form class="sheet" id="suggest-form" novalidate>
      ${sheetHead("What would make this nicer?")}
      <textarea class="input" name="text" maxlength="1000" rows="5" aria-label="Your idea" placeholder="A feature you'd like, or something that isn't working">${esc(suggestDraft)}</textarea>
      <p class="hint">Only whoever runs the club sees this, with your name.</p>
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Send it</button>
    </form>`;
}

function renderPeopleSheet() {
  if (!isOwner()) { sheet.innerHTML = ""; return sheet.close(); }
  removing = null;
  sheet.innerHTML = `
    <div class="sheet">
      ${sheetHead("People")}
      <div id="people-todo" class="stack"></div>
      <div id="invite" class="stack"><h4>Invite someone</h4>
        <label class="field"><span>Their name</span><input class="input" name="name" maxlength="40" autocomplete="off" value="${esc(inviteDraft.name)}"></label>
        <label class="field"><span>Phone number <small>(or pick them in Messages)</small></span><input class="input" name="phone" type="tel" maxlength="24" autocomplete="off" value="${esc(inviteDraft.phone)}"></label>
        <p class="error" id="sheet-error" hidden></p>
        <button type="button" class="btn" data-sheet="send-invite">Text the invite</button>
        <button type="button" class="link-btn more" data-sheet="copy-invite">Copy it instead</button>
        <p class="hint">The link gets one person in without asking you, and works for 30 days. The text comes from your own phone, and the number isn't saved.</p></div>
      <div id="people-lists" class="stack"></div>
    </div>`;
  drawPeople();
}
const THINGS = { plan: "Idea or event", post: "Wall post", photo: "Photo", plans: "Comment", album: "Album comment", wall: "Wall reply" };
// Leaves the invite form alone, so nobody loses what they're typing.
function drawPeople() {
  const todo = sheetKind === "people" && sheet.querySelector("#people-todo");
  if (!todo || !S.people) return;
  const { requests, invites, removed, suggestions } = S.people;
  const button = (act, id, label, more = "") => `<button type="button" class="small-btn ${more}" data-sheet="${act}" data-val="${esc(id)}">${label}</button>`;
  const link = (act, id, label) => `<button type="button" class="link-btn" data-sheet="${act}" data-val="${esc(id)}">${label}</button>`;
  // Two taps for anything that takes something away.
  const twice = (act, id, label, sure) => `<button type="button" class="link-btn ${removing === act + id ? "danger" : ""}" data-sheet="${act}" data-val="${esc(id)}">${removing === act + id ? sure : label}</button>`;
  const canRemove = (uid) => S.members[uid] && !S.owners.includes(uid);
  todo.innerHTML = (requests.length ? `<h4>Wants to join</h4>${requests.map((r) => `
      <div class="ask"><b>${esc(r.name)}</b><small>${esc(r.email || "No email")}${r.verified ? "" : " (email not confirmed)"} · ${timeAgo(r.at)}</small>
        <div class="ask-btns">${button("let-in", r.id, "Let in", "primary")}${button("turn-down", r.id, "Say no")}</div></div>`).join("")}` : "")
    + (reportsByThing().length ? `<h4>Reported</h4>${reportsByThing().map((r) => `
      <div class="ask"><b>${THINGS[r.kind] || "Post"} by ${esc(nameOf(r.by))}</b><small>Reported by ${esc(listText(r.from.map(nameOf)))} · ${timeAgo(r.at)}</small>
        ${r.thumb ? `<img src="${esc(r.thumb)}" alt="The reported photo">` : `<p class="words">${esc(r.text)}</p>`}
        <div class="ask-btns">${button("keep-it", r.ids[0], "Keep it")}${button("remove-it", r.ids[0], removing === `remove-it${r.ids[0]}` ? "Tap again to remove" : "Remove it", removing === `remove-it${r.ids[0]}` ? "primary" : "")}</div>
        <div class="ask-btns">${link("see-it", r.ids[0], "See where it is")}${canRemove(r.by) ? twice("remove-person", r.by, `Remove ${esc(nameOf(r.by))} from the club`, "Tap again to remove them") : ""}</div></div>`).join("")}` : "");
  const row = (name, small, buttons) => `<div class="group-row"><div><b>${esc(name)}</b>${small ? `<small>${small}</small>` : ""}</div><div class="date-btns">${buttons}</div></div>`;
  sheet.querySelector("#people-lists").innerHTML =
    (invites.length ? `<div><h4>Invites not used yet</h4>${invites.map((i) => row(i.name, i.expires < Date.now() ? "Ran out" : `Code ${showCode(i.id)} · ${timeAgo(i.at)}`,
      `${i.expires < Date.now() ? "" : link("resend-invite", i.id, "Text") + link("copy-again", i.id, "Copy")}${link("cancel-invite", i.id, "Cancel")}`)).join("")}</div>` : "")
    + (suggestions.length ? `<div><h4>Ideas for the app</h4>${suggestions.map((x) => row(nameOf(x.by), `${esc(x.text)}<br>${timeAgo(x.at)}`, link("clear-idea", x.id, "Clear"))).join("")}</div>` : "")
    + `<div><h4>In the club</h4>${row(S.members[S.user.uid]?.name || "You", "You run the club", "")}${otherMembers().map((m) =>
      row(m.name, "", canRemove(m.uid) ? twice("remove-person", m.uid, "Remove", "Tap again to remove") : "")).join("")}</div>`
    + (removed.length ? `<div><h4>Can't come back without you</h4>${removed.map((r) => row(r.name, timeAgo(r.at), link("let-back", r.id, "Let back in"))).join("")}</div>` : "");
}
async function ownerTap(act, id, el) {
  if (["remove-person", "remove-it"].includes(act) && removing !== act + id) { removing = act + id; return drawPeople(); }
  removing = null;
  const { requests, removed } = S.people;
  const thing = reportsByThing().find((r) => r.ids.includes(id));
  if (act === "see-it") {
    if (!thing) return;
    const p = ["post", "wall"].includes(thing.kind) ? null : await api.getPlan(thing.post).catch(() => null);
    if (!["post", "wall"].includes(thing.kind) && !p) return toast("That's on a plan you weren't invited to, or it's gone. You can still remove it here.");
    sheet.close();
    linked = `${{ post: "wall:", wall: "wall:", photo: "album:", album: "album:", plans: "comments:", plan: "" }[thing.kind]}${thing.post}`;
    return openLinked();
  }
  el.disabled = true;
  try {
    if (act === "let-in") { const r = requests.find((x) => x.id === id); await api.letIn(id, r.name); toast(`${r.name} is in`); }
    if (act === "turn-down") { await api.keepOut(id, requests.find((x) => x.id === id).name); toast("Turned down"); }
    if (act === "let-back") { const r = removed.find((x) => x.id === id); await api.letIn(id, r.name); toast(`${r.name} is back in`); }
    if (act === "remove-person") { const { name } = S.members[id]; await api.keepOut(id, name); toast(`${name} is out of the club`); }
    if (act === "cancel-invite") await api.cancelInvite(id);
    if (act === "clear-idea") await api.clearSuggestion(id);
    if (act === "keep-it") await api.dismissReports(thing.ids);
    if (act === "remove-it") { await api.removeReported(thing.ids); toast("Removed. It takes a few seconds to disappear."); }
  } catch (e) { toast(friendlyError(e)); }
  drawPeople();
}

function renderProfileSheet() {
  const me = S.members[S.user.uid] || S.member;
  sheet.innerHTML = `
    <form class="sheet" id="profile-form" novalidate>
      ${sheetHead("You")}
      <label class="field"><span>Your name in the club</span>
        <input class="input" name="name" maxlength="40" value="${esc(me.name)}" required></label>
      <button class="btn" type="submit">Save name</button>
      ${isOwner() ? `<div class="group-row"><div><b>People</b><small>${toDo() ? `${toDo()} waiting for you` : "Invite, approve or remove people"}</small></div>
          <button type="button" class="small-btn ${toDo() ? "primary" : ""}" data-sheet="people">Open</button></div>` : ""}
      <div class="group-row"><div><b>Got an idea for the app?</b><small>Ask for a feature, or say what isn't working</small></div>
          <button type="button" class="small-btn" data-sheet="suggest">Tell us</button></div>
      ${NOTIFY_ON ? `<div class="group-row"><div><b>Notifications on this phone</b>
          <small>Invites, changes to plans you're in, comments and replies to you, and reminders you ask for</small></div>
          <button type="button" class="small-btn ${pushOn() ? "" : "primary"}" data-sheet="push">${pushOn() ? "Turn off" : "Turn on"}</button></div>` : ""}
      <div class="field"><span>Your private groups</span>
        ${S.groups.length ? S.groups.map((g) => `
          <div class="group-row"><div><b>${esc(g.name)}</b><small>${esc(namesText(g.memberIds))}</small></div>
            <button type="button" class="link-btn" data-sheet="delete-group" data-val="${esc(g.id)}">Delete</button></div>`).join("")
          : `<p class="hint">None yet. When you post, choose people, then tap “Save as group”.</p>`}
      </div>
      <button class="btn secondary" type="button" data-sheet="signout">Sign out</button>
      <p class="hint center">Signed in as ${esc(S.user.email)}</p>
    </form>`;
}

// When a calendar day has more than one event
function renderDaySheet() {
  const from = new Date(dayShown).setHours(0, 0, 0, 0), to = new Date(from).setHours(24);
  const on = S.plans.filter((p) => p.status === "scheduled" && !hasDeclined(p)).flatMap((p) => datesBetween(p, from, to).map((at) => ({ p, at }))).sort((a, b) => a.at - b.at);
  sheet.innerHTML = `
    <div class="sheet">
      ${sheetHead(fmtDay(from))}
      ${on.map(({ p, at }) => `<button class="line" data-action="open" data-id="${esc(p.id)}" data-at="${at}">${h.pic(p)}<span><b>${esc(p.title)}</b><small>${whereLine(p)}</small></span>${ICO.go}</button>`).join("")}
    </div>`;
}

// ── Comments, for ideas, events, albums and wall posts ──────
const TALK_PAGE = 100;
// kind: "plans" (an idea or event, shown in full above its comments), "album" or "wall".
// post: used when it isn't in the loaded lists, such as when a notification opens the app.
// at: which date of a repeating event was tapped. end: start at the comments.
function openTalk(kind, id, { post = null, at = null, end = false } = {}) {
  stopTalk();
  S.talk = { kind, id, post, at, end, max: TALK_PAGE, comments: [], loaded: false, replyTo: null, confirm: null, stop: null };
  if (kind !== "wall") S.talk.unfollow = follow(id);
  watchComments();
  openSheet(kind === "plans" ? "more" : "talk");
  sheet.scrollTop = 0;
  if (end) showComments();
}
function showComments() { sheet.querySelector(".cm")?.scrollIntoView({ block: "start" }); }
function watchComments() {
  const talk = S.talk;
  talk.stop?.();
  talk.stop = api.watchComments(talk.kind, talk.id, talk.max, (comments) => {
    const first = !talk.loaded;
    talk.comments = comments; talk.loaded = true; drawComments();
    if (first && talk.end && S.talk === talk) showComments();
  }, (e) => { talk.loaded = true; toast(friendlyError(e)); drawComments(); });
}
function stopTalk() {
  S.talk?.unfollow?.();
  S.talk?.stop?.();
  S.talk = null;
}
sheet.addEventListener("close", () => { if (!sheet.open) stopTalk(); });   // open means it already moved on to something else
function talkPost() {
  const { kind, id, post } = S.talk;
  return (kind === "wall" ? S.wall?.posts.find((w) => w.id === id) : findPlan(id)) || post;
}
function commentBox(hint) {
  return `<form id="talk-form" class="talk-form" novalidate>
        <p class="hint" id="talk-replying" hidden></p>
        <div class="box0"><textarea name="text" rows="1" maxlength="1000" aria-label="${hint}" placeholder="${hint}"></textarea><button type="submit" aria-label="Send">${ICO.send}</button></div>
      </form>`;
}
function renderTalkSheet() {
  const post = talkPost();
  if (!post) return sheet.close();
  const wall = S.talk.kind === "wall";
  sheet.innerHTML = `
    <div class="sheet talk-sheet">
      ${wall ? `${closeButton}<div class="cr top">${face(post.by)}<span><b>${esc(nameOf(post.by))}</b><small>${timeAgo(post.at)} ${audienceTag(post)}</small></span></div><p class="wt">${esc(post.text)}</p>
        ${post.by === S.user.uid ? "" : `<div class="comment-btns"><button type="button" class="link-btn" data-sheet="report-post">${reportWord()}</button></div>`}`
        : `${sheetHead("Comments")}<p class="hint">on the ${esc(post.title)} photos</p>`}
      <div class="cm"><div id="talk-list"></div></div>
      <p class="hint">Anyone who can see this ${wall ? "post" : "album"} can see your ${wall ? "reply" : "comment"}.</p>
      ${commentBox(wall ? "Write a reply" : "Add a comment")}
    </div>`;
  drawComments();
}

// An idea, poll or event in full: everything you can do with it, then its comments.
function renderMoreSheet() {
  const p = talkPost();
  if (!p) return sheet.close();
  sheet.innerHTML = `
    <div class="sheet talk-sheet">${closeButton}<div id="more-top" class="stack"></div>
      <div class="cm"><h4>${p.status === "scheduled" ? "Comments" : "Work out the details"}</h4><div id="talk-list"></div></div>
      ${commentBox("Add a comment")}</div>`;
  drawMore();
  drawComments();
}
// Redraws the top half only, so nobody loses what they're typing.
function drawMore() {
  const top = S.talk?.kind === "plans" && sheet.querySelector("#more-top");
  if (!top) return;
  const p = talkPost();
  if (!p) return sheet.close();
  const mine = isMine(p), host = isHost(p), over = isOver(p), series = repeats(p), at = S.talk.at || p.startAt;
  const fact = (icon, text) => `<li>${ICO[icon]}<span>${text}</span></li>`;
  const people = meFirst(p.interested), cant = p.declined || [];
  const button = (action, label, more = "") => `<button class="small-btn" data-action="${action}" data-id="${esc(p.id)}" ${more}>${label}</button>`;
  let act = "";
  if (p.status === "idea") {
    act = over ? (host ? `<button class="in" data-action="revive" data-id="${esc(p.id)}">Bring it back</button>` : "")
      : `<p class="st">${h.status(p)}</p>${canPlan(p) ? planButton(p) : ""}${canPlan(p) && isMine(p) ? "" : inButton(p)}`;
  } else if (p.status === "polling") {
    const best = leader(p);
    act = `${voteRows(p, host)}${host ? (best.who.length ? `<button class="in set" data-action="lock" data-id="${esc(p.id)}" data-opt="${esc(best.id)}">Make it ${fmtDay(best.startAt)}</button>` : "") : `<p class="st">${picks(p)} the date.</p>`}
      ${answers(p, "I'm in")}`;
  } else if (!over) {
    act = answers(p, "I'm going");
    if (isIn(p)) {
      if (series) act += `<p class="hint">${skips(p, S.user.uid) ? `You're skipping ${fmtDay(p.startAt)}.` : `Can't make ${fmtDay(p.startAt)}?`} <button class="link-btn" data-action="skip-next" data-id="${esc(p.id)}">${skips(p, S.user.uid) ? "I can come after all" : "Skip just this one"}</button></p>`;
      act += `<div class="ex">${button("calendar", `${ICO.cal}Add to calendar`, `aria-expanded="${!!S.talk.calendar}"`)}
        ${NOTIFY_ON && (series || p.startAt - Date.now() > 24 * 3600 * 1000) ? button("remind", S.reminders.has(p.id) ? `${ICO.check}Reminder set` : `${ICO.bell}Remind me`, `aria-pressed="${S.reminders.has(p.id)}"`) : ""}</div>
        ${S.talk.calendar ? `<div class="ex">${button("ics", "Apple or Outlook")}<a class="small-btn" href="${esc(googleCalendarUrl(p))}" target="_blank" rel="noopener">Google Calendar</a></div>` : ""}`;
    }
  }
  const tools = [
    series && p.status === "scheduled" && !over && button("dates", "See all dates"),
    p.status === "scheduled" && started(p) && photosButton(p),
    cameButton(p),
    host && !(p.status === "scheduled" && started(p)) && newSince(p).length && button("add-new", newSince(p).length === 1 ? `Add ${esc(newSince(p)[0].name)}, who's new` : `Add ${newSince(p).length} new members`),
    host && p.status === "idea" && !over && !canPlan(p) && button("plan-it", "Pick a time now"),
    host && p.status === "idea" && !over && button("edit-idea", "Edit"),
    host && p.status === "scheduled" && !over && button("edit-event", "Edit"),
    mine && !over && button("hosts", coHosts(p).length ? "Co-hosts" : "Add co-hosts"),
    mine && (series && p.status === "scheduled" && !over ? `<button class="link-btn" data-action="dates" data-id="${esc(p.id)}">Cancel…</button>`
      : deleteButton(p, p.status === "idea" ? "Delete idea" : over ? "Delete event" : "Cancel event")),
    host && !mine && `<button class="link-btn ${S.confirmStepDown === p.id ? "danger" : ""}" data-action="step-down" data-id="${esc(p.id)}">${S.confirmStepDown === p.id ? "Tap again to stop" : "Stop co-hosting"}</button>`,
    !mine && `<button class="link-btn ${S.confirmReport === p.id ? "danger" : ""}" data-action="report-plan" data-id="${esc(p.id)}">${reportWord(S.confirmReport === p.id)}</button>`
  ].filter(Boolean).join("");
  top.innerHTML = `<div class="hero-pic">${h.pic(p)}</div><h3>${esc(p.title)}</h3>${p.details ? `<p class="words">${esc(p.details)}</p>` : ""}
    <ul>${p.status === "polling" ? "" : fact("cal", p.status === "idea" ? esc(whenText(p)) : `${fmtDay(at)} · ${fmtTime(at)} to ${fmtTime(at + endOf(p) - p.startAt)}`)}
      ${series ? fact("loop", `${repeatLabel(p)}${p.status === "idea" ? ". Say you're in if you can come regularly." : ""}`) : ""}
      ${p.location ? fact("pin", esc(p.location)) : ""}
      ${fact(p.audience === "everyone" ? "all" : "lock", p.audience === "everyone" ? `Everyone${newSince(p).length ? ` who was in the club when ${mine ? "you" : "they"} posted it` : ""} can see this` : `Only ${esc(listText(meFirst(p.visibleTo.filter((u) => S.members[u])).map((u) => (u === S.user.uid ? "you" : nameOf(u)))))} can see this`)}</ul>
    <p class="hint">Posted by ${mine ? "you" : esc(nameOf(p.createdBy))} ${timeAgo(p.createdAt)}${coHosts(p).length ? `. Co-host${coHosts(p).length > 1 ? "s" : ""}: ${esc(listText(meFirst(coHosts(p)).map((u) => (u === S.user.uid ? "you" : nameOf(u)))))}` : ""}</p>
    <div class="ppl">${people.map((u) => `<span class="${p.status === "scheduled" && skips(p, u) ? "skipping" : ""}">${face(u)}${esc(nameOf(u))}${p.status === "scheduled" && skips(p, u) ? "<small>skipping the next one</small>" : ""}</span>`).join("") || `<p class="hint">No one's in yet.</p>`}</div>
    ${cant.length ? `<p class="hint">Can't make it: ${esc(cant.map(nameOf).join(", "))}</p>` : ""}
    ${act}${tools ? `<div class="tools">${tools}</div>` : ""}`;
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
    : (comments.length >= max ? `<button type="button" class="link-btn more" data-sheet="more-comments">See earlier</button>` : "")
      + [...threads].map(([key, all]) => {
        const first = byId.get(key);
        const replies = all.filter((c) => c !== first);
        return `<div class="thread">${first ? commentRow(first) : `<p class="hint">${comments.length >= max ? "Earlier comment" : "Deleted comment"}</p>`}
          ${replies.length ? `<div class="replies">${replies.map((c) => commentRow(c, byId.get(c.to))).join("")}</div>` : ""}</div>`;
      }).join("")
      + (comments.length ? "" : `<p class="hint">${kind === "wall" ? "No replies yet." : "No comments yet."}</p>`);
}
function commentRow(c, answered) {
  const mine = c.by === S.user.uid;
  const post = talkPost();
  const canDelete = mine || (post && (post.createdBy || post.by) === S.user.uid);
  const sure = S.talk.confirm === c.id;
  // Say who a reply is for when it answers another reply.
  const to = answered && answered.id !== c.thread ? `to ${answered.by === S.user.uid ? "you" : esc(nameOf(answered.by))} · ` : "";
  return `<div class="cr">${face(c.by)}<div><b>${esc(nameOf(c.by))} <small>${to}${timeAgo(c.at)}</small></b>
    <p class="words">${esc(c.text)}</p>
    <div class="comment-btns"><button type="button" class="link-btn" data-sheet="reply" data-val="${esc(c.id)}">Reply</button>
      ${canDelete ? `<button type="button" class="link-btn ${sure ? "danger" : ""}" data-sheet="delete-comment" data-val="${esc(c.id)}">${sure ? "Tap again to delete" : "Delete"}</button>`
        : `<button type="button" class="link-btn ${S.talk.confirm === `report:${c.id}` ? "danger" : ""}" data-sheet="report-comment" data-val="${esc(c.id)}">${reportWord(S.talk.confirm === `report:${c.id}`)}</button>`}</div></div></div>`;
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
    <form class="sheet" id="wall-form" novalidate>
      ${sheetHead("Say something nice")}
      <textarea class="input" name="text" maxlength="1000" rows="4" aria-label="Your post" placeholder="Or anything, really">${esc(wallDraft)}</textarea>
      <p class="hint">Everyone in the club now can see this and reply. People who join later won't.</p>
      <p class="error" id="sheet-error" hidden></p>
      <button class="btn" type="submit">Post it</button>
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
  const mine = isMine(p);
  const going = p.interested.includes(uid);
  const mySkips = p.skips?.[uid] || [];
  const btn = (action, at, label) => `<button type="button" class="small-btn" data-sheet="${action}" data-val="${at}">${label}</button>`;
  sheet.innerHTML = `
    <div class="sheet">
      ${sheetHead("Coming dates")}
      <p class="hint">${esc(p.title)} · ${repeatLabel(p)}${going ? "" : ". Say you're going to pick which dates you can make."}</p>
      ${upcoming(p, Date.now(), 8).map((at) => {
        const off = isCancelled(p, at);
        const n = p.interested.filter((u) => !(p.skips?.[u] || []).includes(at)).length;
        return `<div class="date-line"><div class="${off ? "off" : ""}"><b>${fmtDay(at)}</b><br><small class="hint">${off ? "Cancelled" : `${fmtTime(at)} · ${n} going`}</small></div>
          <div class="date-btns">${going && !off ? btn("skip", at, mySkips.includes(at) ? "✓ Skipping" : "Skip") : ""}
          ${isHost(p) ? btn("cancel-date", at, off ? "Put back" : "Cancel date") : ""}</div></div>`;
      }).join("")}
      ${mine ? `<button type="button" class="link-btn ${endingSeries ? "danger" : ""}" data-sheet="end-series">${endingSeries ? "Tap again to end the whole series" : "End the whole series"}</button>` : ""}
    </div>`;
}
async function toggleSkip(p, at) {
  const now = Date.now(), current = (p.skips?.[S.user.uid] || []).filter((x) => x > now - 24 * 3600 * 1000);
  await api.setSkips(S.user.uid, p.id, current.includes(at) ? current.filter((x) => x !== at) : [...current, at]);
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
    <div class="sheet">
      ${sheetHead("Put This Is Nice on your phone")}
      <p class="hint">It takes about a minute, and then it opens like any other app.</p>
      <ol class="guide">${steps.map(([text, pic]) => `<li><div><p>${text}</p>${pic}</div></li>`).join("")}</ol>
      <button type="button" class="btn secondary" data-sheet="close">Close</button>
    </div>`;
}

const SHEETS = {
  post: renderPostSheet, event: renderEventSheet, idea: renderIdeaSheet, plan: renderPlanSheet, revive: renderReviveSheet, dates: renderDatesSheet, day: renderDaySheet,
  hosts: renderHostsSheet, came: renderCameSheet, more: renderMoreSheet, talk: renderTalkSheet, wall: renderWallSheet, looks: renderLooksSheet, profile: renderProfileSheet, people: renderPeopleSheet, suggest: renderSuggestSheet, install: renderInstallSheet
};
function openSheet(kind) {
  if (!["more", "talk"].includes(kind)) stopTalk();
  if (kind !== sheetKind) sheet.scrollTop = 0;
  sheetKind = kind;
  SHEETS[kind]();
  if (!sheet.open && sheet.innerHTML) sheet.showModal();
}
function rerenderSheet() {
  // Keep scroll position when the sheet redraws.
  const body = sheet.querySelector(".sheet");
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
  if (!el) return onAction(e);
  const val = el.dataset.val;
  const d = openDraft();
  switch (el.dataset.sheet) {
    case "close": sheet.close(); break;
    case "copy-link":
      try { await navigator.clipboard.writeText(location.origin + location.pathname); el.textContent = "Copied ✓"; }
      catch (ex) { el.outerHTML = `<input class="input" readonly value="${esc(location.origin + location.pathname)}">`; }
      break;
    case "when": d.when = val; d.dated = false; rerenderSheet(); break;
    case "dated": d.dated = true; rerenderSheet(); break;
    case "repeat": d.repeat = val; rerenderSheet(); break;
    case "post-when": d.when = val; if (val === VOTE) d.time ||= "18:00"; rerenderSheet(); break;
    case "sure": d.sure = val === "yes"; rerenderSheet(); break;
    case "need": d.minPeople = Number(val); rerenderSheet(); break;
    case "show": d.show[val] = !d.show[val]; rerenderSheet(); break;
    case "add-date": d.dates.push(""); rerenderSheet(); break;
    case "pic": d.pic = val; rerenderSheet(); break;
    case "pic-own": d.pic = d.own; rerenderSheet(); break;
    case "own-pic": coverPicker.click(); break;
    case "set-look": useLook(val); render(); rerenderSheet(); break;
    case "audience": d.audience = val; rerenderSheet(); break;
    case "person": d.picked.has(val) ? d.picked.delete(val) : d.picked.add(val); rerenderSheet(); break;
    case "host":
      if (d.hosts.has(val)) d.hosts.delete(val);
      else if (d.hosts.size < MAX_HOSTS) d.hosts.add(val);
      else toast(`Up to ${MAX_HOSTS} co-hosts`);
      rerenderSheet();
      break;
    case "group": {
      const g = S.groups.find((x) => x.id === val);
      if (!g) break;
      const ids = g.memberIds.filter((u) => S.members[u] && u !== S.user.uid && !d.hosts.has(u));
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
    case "people": openSheet("people"); break;
    case "suggest": openSheet("suggest"); break;
    case "send-invite": await sendInvite(false); break;
    case "copy-invite": await sendInvite(true); break;
    case "resend-invite": openMessages("", S.people.invites.find((x) => x.id === val)); break;
    case "copy-again": await copyInvite(S.people.invites.find((x) => x.id === val)); break;
    case "report-comment": {
      const c = S.talk.comments.find((x) => x.id === val), { kind, id } = S.talk;
      if (S.talk.confirm !== `report:${val}`) { S.talk.confirm = `report:${val}`; drawComments(); break; }
      S.talk.confirm = null; drawComments();
      await report({ kind, post: id, item: c.id, by: c.by, text: c.text });
      break;
    }
    case "report-post": {
      if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = reportWord(true); break; }
      const w = talkPost();
      if (await report({ kind: "post", post: w.id, item: w.id, by: w.by, text: w.text }) && isOwner()) sheet.close();
      else { delete el.dataset.sure; el.textContent = reportWord(); }
      break;
    }
    case "let-in": case "turn-down": case "remove-person": case "let-back": case "cancel-invite": case "clear-idea": case "remove-it": case "keep-it": case "see-it":
      await ownerTap(el.dataset.sheet, val, el); break;
    case "push":
      el.disabled = true;
      if (pushOn()) { await turnOffPush(); toast("Notifications are off on this phone"); render(); }
      else if (await turnOnPush()) toast("Notifications are on");
      if (sheetKind === "profile" && sheet.open) rerenderSheet();
      break;
  }
});

sheet.addEventListener("input", (e) => {
  const t = e.target;
  if (sheetKind === "suggest") suggestDraft = t.value;
  if (sheetKind === "people") inviteDraft[t.name] = t.value;
  if (sheetKind === "wall") wallDraft = t.value;
  if (t.form?.id === "talk-form") { t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight + 3, 140)}px`; }
  if (sheetKind === "post") {
    if (t.name === "vote-date") S.draft.dates[t.dataset.i] = t.value;
    else if (t.name === "duration") S.draft.durationMins = Number(t.value);
    else if (["title", "details", "location", "date", "time"].includes(t.name)) S.draft[t.name] = t.value;
  }
  if (sheetKind === "revive" && ["date", "time"].includes(t.name)) reviveDraft[t.name] = t.value;
  if (sheetKind === "idea" && ["title", "details", "location", "date", "time"].includes(t.name)) ideaDraft[t.name] = t.value;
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
  // Some phones only report a finished choice.
  const { name, value } = e.target;
  if (name === "duration") ({ plan: planDraft, event: eventDraft, post: S.draft })[sheetKind].durationMins = Number(value);
  if (sheetKind === "post" && name === "vote-date") S.draft.dates[e.target.dataset.i] = value;
  if (["date", "time"].includes(name)) {
    openDraft()[name] = value;
    if (name === "date" && ((sheetKind === "post" && S.draft.show.repeat) || (sheetKind === "idea" && ideaDraft.repeat !== "none"))) rerenderSheet();
  }
  if (sheetKind === "event" && e.target.name === "start") {
    eventDraft.value = e.target.value;
    if (eventDraft.repeat !== "none") rerenderSheet();   // the "Every Friday" text follows the date
  }
});

sheet.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('[type="submit"]');
  const uid = S.user.uid;

  if (e.target.id === "talk-form") return sendComment(e.target);

  if (sheetKind === "wall") {
    const text = wallDraft.trim();
    if (!text) return sheetError("Write something first.");
    btn.disabled = true;
    try {
      await api.addWallPost(uid, { text, audience: "everyone", visibleTo: visibleFor({ audience: "everyone" }) });
      wallDraft = "";
      sheet.close(); window.scrollTo(0, 0);
      toast("Posted");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "post") return sendPost(btn);
  if (sheetKind === "idea") return saveIdea(btn);

  if (sheetKind === "hosts") {
    btn.disabled = true;
    try { await api.setHosts(hostsDraft.planId, [...hostsDraft.hosts]); sheet.close(); toast("Co-hosts saved"); }
    catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "came") {
    const { planId, picked } = cameDraft, uids = [...picked];
    if (!uids.length) return sheetError("Tap whoever came first.");
    btn.disabled = true;
    try {
      await api.addPeople(planId, uids);
      sheet.close();
      toast(`${namesText(uids)} can see it now`);
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; return; }
    // Past events aren't live, so fetch the new guest list.
    try { const fresh = await api.getPlan(planId); if (fresh) freshen(fresh); } catch (ex) { /* it shows next time */ }
  }

  if (sheetKind === "revive") {
    const { error, ...time } = readWhen(reviveDraft);
    if (error) return sheetError(error);
    btn.disabled = true;
    try {
      await api.reviveIdea(reviveDraft.planId, time);
      S.past?.items.delete(reviveDraft.planId);
      sheet.close(); render(); window.scrollTo(0, 0);
      toast("It's back on the list");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "event") {
    const d = eventDraft;
    const title = d.title.trim();
    if (!title) return sheetError("Give your event a short title.");
    if (!d.value) return sheetError("Add a date and time.");
    if (d.audience === "people" && !d.picked.size && !d.hosts.size) return sheetError("Pick at least one person, or choose Everyone.");
    // Only a new time has to be in the future, so you can still fix details once an event has started.
    const sameTime = d.value === d.originalValue;
    // A series keeps its first date unless its time or rhythm changed.
    const startAt = sameTime && d.repeat === d.originalRepeat ? d.startAt : new Date(d.value).getTime();
    if (!sameTime && startAt < Date.now()) return sheetError("That time is in the past.");
    const data = {
      title, details: d.details.trim(), startAt, durationMins: d.durationMins, location: d.location.trim(), pic: picName(d),
      audience: d.audience, visibleTo: visibleFor(d, S.plans.find((x) => x.id === d.planId))
    };
    if (d.repeat !== "none" || d.originalRepeat !== "none") data.repeat = d.repeat;
    btn.disabled = true;
    try {
      await api.editEvent(d.planId, data, droppedBy(d, S.plans.find((x) => x.id === d.planId)));
      sheet.close();
      toast("Event updated");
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
      toast(options.length === 1 ? "It's on!" : "Poll sent. Friends can vote now.");
    } catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }

  if (sheetKind === "suggest") {
    const text = suggestDraft.trim();
    if (!text) return sheetError("Write something first.");
    btn.disabled = true;
    try { await api.suggest(uid, text); suggestDraft = ""; sheet.close(); toast("Sent. Thank you!"); }
    catch (ex) { sheetError(friendlyError(ex)); btn.disabled = false; }
  }
  if (sheetKind === "profile") {
    const name = e.target.name.value.trim();
    if (!name) return;
    try { await api.updateName(uid, name); toast("Saved"); } catch (ex) { toast(friendlyError(ex)); }
  }
});

// "This is nice.", when enough people are in. It leaves by itself.
const moment = document.createElement("dialog");
moment.className = "moment-dlg";
document.body.appendChild(moment);
moment.addEventListener("click", () => moment.close());
let momentTimer;
function showMoment(p) {
  moment.innerHTML = `<button class="moment">${appIcon(look)}<strong>This is nice.</strong><span>${esc(p.title.replace(/\?$/, ""))} is on. ${picks(p)} the time.</span></button>`;
  moment.showModal();
  clearTimeout(momentTimer);
  momentTimer = setTimeout(() => moment.close(), 3200);
}

// ── Taps on the main screen, and inside an open idea or event ──
$app.addEventListener("click", onAction);
async function onAction(e) {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;
  const p = id ? findPlan(id) : null;
  if (!action.startsWith("delete") && S.confirmDelete) { S.confirmDelete = null; render(); }

  switch (action) {
    case "google":
      await tryGoogle(); break;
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
    case "looks": openSheet("looks"); break;
    case "new-post":
      openSheet(S.tab === "wall" ? "wall" : "post");
      sheet.querySelector('[name="title"], [name="text"]').focus();
      break;
    case "open": if (p) openTalk("plans", id, { post: p, at: Number(el.dataset.at) || null }); break;
    case "day": dayShown = Number(el.dataset.at); openSheet("day"); break;
    case "calendar": S.talk.calendar = !S.talk.calendar; drawMore(); break;
    case "nice": {
      if (!p || S.pending.has(id)) break;
      S.pending.add(id);
      try {
        await api.setNice(S.user.uid, id, !(p.nice || []).includes(S.user.uid));
        if (S.past?.items.has(id)) freshen(await api.getPlan(id));
      } catch (ex) { toast(friendlyError(ex)); }
      S.pending.delete(id); render();
      break;
    }
    case "edit-idea": if (p) { ideaDraft = ideaDraftFrom(p); openSheet("idea"); } break;
    case "edit-event": if (p) { eventDraft = eventDraftFrom(p); openSheet("event"); } break;
    case "hosts": if (p) { hostsDraft = { planId: id, hosts: new Set(coHosts(p)) }; openSheet("hosts"); } break;
    case "who-came": if (p) { cameDraft = { planId: id, plan: p, picked: new Set() }; openSheet("came"); } break;
    case "step-down":
      if (S.confirmStepDown !== id) { S.confirmStepDown = id; drawMore(); break; }
      S.confirmStepDown = null;
      try { await api.stepDown(S.user.uid, id); toast("You're not a co-host any more"); } catch (ex) { toast(friendlyError(ex)); }
      drawMore();
      break;
    case "plan-it":
      planDraft = { planId: id, options: [blankOption()], location: p?.location || "", durationMins: 120 };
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
    case "talk": if (p) openTalk("plans", id, { post: p, end: true }); break;
    case "talk-album": openTalk("album", id, { post: p }); break;
    case "talk-wall": openTalk("wall", el.dataset.post); break;
    case "more-wall": watchWall(S.wall.max + WALL_PAGE); break;
    case "report-plan":
      if (S.confirmReport !== id) { S.confirmReport = id; drawMore(); break; }
      S.confirmReport = null;
      if (await report({ kind: "plan", post: id, item: id, by: p.createdBy, text: p.title }) && isOwner()) sheet.close();
      else drawMore();
      break;
    case "add-new": {
      const added = newSince(p);
      el.disabled = true;
      try { await api.addPeople(id, added.map((m) => m.uid)); toast(`${namesText(added.map((m) => m.uid))} can see it now`); }
      catch (ex) { toast(friendlyError(ex)); el.disabled = false; }
      break;
    }
    case "people": openSheet("people"); break;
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
    case "open-album": {
      const plan = p;
      if (sheet.open) sheet.close();
      openAlbum(id, plan);
      if (!S.past) loadPast("scheduled");
      if (el.dataset.end) $app.querySelector("#album-comments")?.scrollIntoView({ block: "center" });
      break;
    }
    case "close-album": closeAlbum(); render(); window.scrollTo(0, 0); if (!S.past) loadPast("scheduled"); break;
    case "more-photos": S.album.max += 60; watchAlbum(); break;
    case "add-photos": picker.click(); break;
    case "view-photo": viewPhoto(el.dataset.photo); break;
    case "reset-demo": api.resetDemo(); toast("Demo data reset"); break;
    case "hide-tip": S.installTipHidden = true; writeLocal("nice-install-tip-hidden", "1"); render(); break;
    case "push-on": if (await turnOnPush()) toast("Notifications are on"); break;
    case "hide-push-tip": writeLocal("nice-push-tip-hidden", "1"); render(); break;
    case "remind": {
      const on = !S.reminders.has(id);
      if (on && !pushOn() && !(await turnOnPush())) break;
      try {
        await api.setReminder(S.user.uid, id, on);
        toast(on ? `We'll remind you the day before${repeats(p) ? " each date" : ""}` : "Reminder removed");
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
        if (join && p.status === "scheduled") toast(sheet.open ? "You're going!" : "You're going! Tap it to add it to your calendar.");
        else if (join && p.status === "idea" && p.interested.length + 1 === p.minPeople && !isMine(p)) showMoment(p);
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
      try {
        if (!isIn(p)) await api.setAnswer(S.user.uid, id, "going");   // voting means you're in
        await api.vote(S.user.uid, id, [...mine]);
      } catch (ex) { toast(friendlyError(ex)); }
      S.pending.delete(id); render();
      break;
    }
    case "lock": {
      const opt = p?.options.find((o) => o.id === el.dataset.opt);
      if (!opt) break;
      try { await api.lockTime(id, opt.startAt, p.durationMins || 120, p.repeat); toast(`It's on: ${fmtWhen(opt.startAt)}`); }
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
      try { await api.deletePlan(id); S.past?.items.delete(id); if (sheet.open) sheet.close(); render(); toast("Deleted"); } catch (ex) { toast(friendlyError(ex)); render(); }
      break;
    }
  }
}

$app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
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
    const uid = S.user.uid, name = f.name.value.trim(), typed = f.code ? cleanCode(f.code.value) : "";
    S.door.name = f.name.value;
    if (f.code) S.door.code = f.code.value;
    if (!name) { S.joinError = "Tell us your name."; return render(); }
    S.busy = true; S.joinError = ""; render();
    try {
      let code = S.door.invited ? readLocal(INVITE_KEY) : "";
      if (typed) {
        if (!(await api.checkDoor(uid, typed)).invited) throw Object.assign(new Error("used-invite"), { code: "used-invite" });
        code = typed;
      }
      S.joining = true;
      if (code) await api.joinWithInvite(uid, name, code);
      else { await api.askToJoin(uid, name); S.door.asked = true; }
    } catch (ex) { S.joining = false; S.joinError = friendlyError(ex); }
    S.busy = false; render();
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
