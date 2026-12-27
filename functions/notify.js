// Decides who gets which notification, and sends them.

import { ZONE as TIME_ZONE, REPEATS, repeats, nextDate, isCancelled, repeatLabel } from "./repeat.js";

const HOUR = 3600 * 1000, DAY = 24 * HOUR;
const IDEAS_AT = 10;   // tell posters about ideas that passed at 10 in the morning, not midnight

const fmt = (ms, options) => new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, ...options }).format(ms);
const fmtWhen = (ms) => `${fmt(ms, { weekday: "short", month: "short", day: "numeric" })}, ${fmt(ms, { hour: "numeric", minute: "2-digit" })}`;
// For a repeating event: its next date, and how often it repeats.
const timeAndPlace = (p, now) => fmtWhen((repeats(p) && nextDate(p, now)) || p.startAt)
  + (repeats(p) ? ` · ${repeatLabel(p)}` : "") + (p.location ? ` · ${p.location}` : "");
const skipping = (p, uid, at) => (p.skips?.[uid] || []).includes(at);

// An idea's "when" is a phrase, or "2027-01-16" / "2027-01-16T19:00" in local time.
function ideaWhen(when) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?$/.exec(when || "");
  if (!m) return when || "";
  const utc = Date.UTC(m[1], m[2] - 1, m[3], m[4] || 12, m[5] || 0);
  const show = (options) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(utc);
  const day = show({ weekday: "short", month: "short", day: "numeric" });
  return m[4] ? `${day}, ${show({ hour: "numeric", minute: "2-digit" })}` : day;
}

// What's different about an idea, for people who already said they're in. A new
// picture or a longer guest list isn't worth a notification.
function ideaChanges(before, after) {
  const differs = (k, empty = "") => (before[k] || empty) !== (after[k] || empty);
  return [
    differs("title") && `the name from “${before.title}”`,
    differs("when") && `the time to ${ideaWhen(after.when)}`,
    differs("minPeople") && `how many people it takes to ${after.minPeople}`,
    differs("location") && (after.location ? `the place to ${after.location}` : "the place"),
    differs("repeat", "none") && "how often it repeats",
    differs("details") && "the details"
  ].filter(Boolean);
}

// members: Map of uid → name, or null just to find out whether there's anything to say.
export function planMessages(planId, before, after, members, now = Date.now()) {
  const plan = after || before;
  const audience = (p) => {
    if (!p) return [];
    return members ? p.visibleTo.filter((u) => members.has(u)) : p.visibleTo;
  };
  const nameOf = (uid) => members?.get(uid) || "Someone";
  const poster = nameOf(plan.createdBy);
  // Whoever made this change: the poster, or a co-host.
  const editor = (before && after?.editedBy) || plan.createdBy;
  const hosts = (p) => p?.hosts || [];
  const notEditor = (uids) => uids.filter((u) => u !== editor);
  const out = [];
  const add = (to, title, body) => { if (to.length) out.push({ to, title, body, planId }); };

  if (!after) {
    if (before.status === "polling" || (before.status === "scheduled" && (repeats(before) ? !before.until : before.startAt > now))) {
      add(notEditor([...new Set([...before.interested, ...hosts(before)])]), `Cancelled: ${plan.title}`, `${poster} called this one off.`);
    }
    return out;
  }

  // Newly invited: everyone on a new post, or people added by an edit.
  const hadIt = new Set(audience(before));
  const invited = audience(after).filter((u) => u !== plan.createdBy && u !== editor && !hadIt.has(u));
  const over = after.status === "scheduled"
    && (repeats(after) ? !!after.until : after.startAt + (after.durationMins || 0) * 60000 < now);
  if (!over) {
    const coHosts = notEditor(hosts(after)).filter((u) => !hosts(before).includes(u));
    add(coHosts, `You're co-hosting: ${after.title}`, `${poster} made you a co-host. You can edit it, pick the time and invite people.`);
    const guests = invited.filter((u) => !coHosts.includes(u));
    if (after.status === "idea") add(guests, `New idea: ${after.title}`, `${poster} wants to know who's in${repeats(after) ? " regularly" : ""}. ${[ideaWhen(after.when), repeatLabel(after)].filter(Boolean).join(" · ")}`.trim());
    if (after.status === "polling") add(guests, `You're invited: ${after.title}`, `${poster} is picking a time. Say if you're in and vote.`);
    if (after.status === "scheduled") add(guests, `You're invited: ${after.title}`, `${poster} · ${timeAndPlace(after, now)}`);
  }
  // A co-host stopped by themselves. (Someone removed from the club isn't in members.)
  if (editor !== plan.createdBy && hosts(before).includes(editor) && !hosts(after).includes(editor) && (!members || members.has(editor))) {
    add([plan.createdBy], `${nameOf(editor)} stopped co-hosting`, `${after.title} is still on your list.`);
  }
  if (before && repeats(after) && after.until && !before.until) {
    add(notEditor([...new Set([...after.interested, ...hosts(after)])]), `Ended: ${after.title}`, `${poster} ended this series. Thanks for being part of it!`);
  }
  if (!before || over) return out;

  // Changes, for people who said they're in, and always for the hosts. For anyone
  // else, saying "Not going" takes you off this list.
  const going = notEditor([...new Set([plan.createdBy, ...hosts(after), ...after.interested])]).filter((u) => !invited.includes(u));
  if (before.status !== after.status) {
    if (after.status === "polling") add(going, `Pick a time: ${after.title}`, `${nameOf(editor)} sent a poll. Tap to vote.`);
    if (after.status === "scheduled") add(going, `It's on: ${after.title}`, timeAndPlace(after, now));
  } else if (after.status === "scheduled") {
    // Single dates of a series, called off or put back.
    const changed = (a, b) => (a.skipDates || []).filter((at) => at > now && !isCancelled(b, at));
    for (const at of changed(after, before)) {
      const next = nextDate(after, now);
      add(going.filter((u) => !skipping(after, u, at)), `Not this time: ${after.title}`,
        `${nameOf(editor)} cancelled ${fmt(at, { weekday: "short", month: "short", day: "numeric" })}.${next ? ` Next one: ${fmtWhen(next)}` : ""}`);
    }
    for (const at of changed(before, after)) add(going.filter((u) => !skipping(after, u, at)), `Back on: ${after.title}`, fmtWhen(at));
    if (before.startAt !== after.startAt || (before.repeat || "none") !== (after.repeat || "none")) add(going, `New time: ${after.title}`, timeAndPlace(after, now));
    else if ((before.location || "") !== (after.location || "")) add(going, `New place: ${after.title}`, timeAndPlace(after, now));
    else if (["title", "details", "durationMins"].some((k) => before[k] !== after[k])) {
      add(going, `Updated: ${after.title}`, `${nameOf(editor)} changed the details. ${timeAndPlace(after, now)}`);
    }
  } else if (after.status === "idea") {
    const back = before.activeUntil < now && after.activeUntil > now;
    const changes = ideaChanges(before, after);
    if (back) add(going, `Back on the list: ${after.title}`, `${ideaWhen(after.when)}. Still in?`);
    else if (changes.length) add(going, `Idea changed: ${after.title}`, `${nameOf(editor)} changed ${changes.join(", ").replace(/, ([^,]*)$/, " and $1")}. Still in?`);
  }
  return out;
}

// A new comment: tells whoever posted the idea, event or wall post, its co-hosts, and whoever
// is being answered. kind: "plans", "album" or "wall". answered: the comment replied to, if any.
export function commentMessages(kind, id, post, comment, answered, members) {
  if (!post) return [];
  const canSee = (u) => members.has(u) && post.visibleTo.includes(u);
  const name = members.get(comment.by) || "Someone";
  const words = comment.text.length > 140 ? `${comment.text.slice(0, 139)}…` : comment.text;
  const link = { planId: id, view: kind === "plans" ? "comments" : kind };
  const about = { wall: "on the wall", album: `on the ${post.title} photos`, plans: `on ${post.title}` }[kind];
  const poster = post.createdBy || post.by;
  const out = [];
  const add = (uid, title) => {
    if (uid && uid !== comment.by && canSee(uid) && !out.some((m) => m.to[0] === uid)) out.push({ to: [uid], title, body: words, ...link });
  };
  add(answered?.by, `${name} replied to you ${about}`);
  add(poster, kind === "wall" ? `${name} replied to your wall post` : `${name} commented ${about}`);
  if (kind === "plans") (post.hosts || []).forEach((uid) => add(uid, `${name} commented ${about}`));
  return out;
}

// Someone asked to join, or joined with an invite. (People the owner lets in
// have no invite, and the owner already knows about them.)
export function doorMessages(kind, uid, person, owners) {
  const to = owners.filter((u) => u !== uid);
  if (!to.length || (kind === "joined" && !person.invite)) return [];
  const [title, body] = kind === "asked"
    ? [`${person.name} wants to join`, "Tap to let them in or say no."]
    : [`${person.name} joined the club`, "They used the invite you sent."];
  return [{ to, title, body, planId: uid, view: "people" }];
}

// Someone reported something. The owner sees it on the People page.
export function reportMessages(report, owners, members) {
  const to = owners.filter((u) => u !== report.from);
  if (!to.length) return [];
  const thing = { photo: "a photo", plan: "an idea or event", post: "a Wall post" }[report.kind] || "a comment";
  const words = report.text ? `: ${report.text.length > 140 ? `${report.text.slice(0, 139)}…` : report.text}` : "";
  return [{ to, title: `${members.get(report.from) || "Someone"} reported ${thing}`,
    body: `From ${members.get(report.by) || "someone"}${words}`, planId: report.item, view: "people" }];
}

// Someone had an idea for the app itself.
export function suggestionMessages(id, { by, text }, owners, members) {
  const to = owners.filter((u) => u !== by);
  return to.length ? [{ to, title: `${members.get(by) || "Someone"} has an idea for the app`, body: text.length > 140 ? `${text.slice(0, 139)}…` : text, planId: id, view: "people" }] : [];
}

export async function loadMembers(db) {
  const snap = await db.collection("members").select("name").get();
  return new Map(snap.docs.map((d) => [d.id, d.get("name")]));
}

export async function send(db, messaging, messages) {
  for (const m of messages) {
    const devices = (await Promise.all(m.to.map((uid) =>
      db.collection("members").doc(uid).collection("devices").get()))).flatMap((s) => s.docs);
    for (let i = 0; i < devices.length; i += 500) {
      const batch = devices.slice(i, i + 500);
      const res = await messaging.sendEachForMulticast({
        tokens: batch.map((d) => d.id),
        data: { title: m.title, body: m.body, planId: m.planId, ...(m.view ? { view: m.view } : {}) },
        webpush: { headers: { Urgency: "high", TTL: String(3 * DAY / 1000) } }
      });
      // Forget phones that uninstalled the app or turned notifications off.
      await Promise.all(res.responses.map((r, k) =>
        ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(r.error?.code)
          ? batch[k].ref.delete() : null));
    }
  }
}

export async function hourly(db, messaging, now) {
  const stateRef = db.doc("jobs/notifications");
  const state = (await stateRef.get()).data() || {};
  const next = { reminded: now + DAY, ideasDay: state.ideasDay || "", ideasTo: state.ideasTo || now - DAY };

  // "Remind me": events that start a day from now, since the last run.
  const from = Math.max(state.reminded || 0, now + DAY - 6 * HOUR);
  const soon = await db.collection("plans").where("startAt", ">", from).where("startAt", "<=", now + DAY).get();
  const series = await db.collection("plans").where("repeat", "in", Object.keys(REPEATS)).get();
  const due = [
    ...soon.docs.filter((d) => !repeats(d.data())).map((d) => [d, d.data().startAt]),
    ...series.docs.map((d) => [d, d.data().status === "scheduled" && !d.data().until ? nextDate(d.data(), from + 1) : null])
      .filter(([d, at]) => at && at > from && at <= now + DAY)
  ];
  for (const [d, at] of due) {
    const p = d.data();
    if (p.status !== "scheduled" || !p.interested.length) continue;
    const refs = p.interested.map((uid) => db.doc(`members/${uid}/reminders/${d.id}`));
    const wanted = (await db.getAll(...refs)).filter((s) => s.exists);
    const to = wanted.map((s) => s.ref.parent.parent.id).filter((uid) => !skipping(p, uid, at));
    if (to.length) await send(db, messaging, [{ to, title: `Tomorrow: ${p.title}`, body: timeAndPlace({ ...p, repeat: "none", startAt: at }), planId: d.id }]);
    if (!repeats(p)) await Promise.all(wanted.map((s) => s.ref.delete()));   // a series keeps reminding
  }

  // Once a day: ideas whose time passed without becoming an event.
  const today = fmt(now, { year: "numeric", month: "2-digit", day: "2-digit" });
  const hour = Number(fmt(now, { hour: "numeric", hourCycle: "h23" }));
  if (hour >= IDEAS_AT && state.ideasDay !== today) {
    const passed = await db.collection("plans").where("activeUntil", ">", next.ideasTo).where("activeUntil", "<=", now).get();
    for (const d of passed.docs) {
      const p = d.data();
      if (p.status !== "idea") continue;
      await send(db, messaging, [{
        to: [p.createdBy, ...(p.hosts || [])], planId: d.id,
        title: `Sorry, “${p.title}” didn't work out this time`,
        body: "Want to pick a new date or bring it back? Tap here."
      }]);
    }
    next.ideasDay = today;
    next.ideasTo = now;
  }
  await stateRef.set(next);
}
