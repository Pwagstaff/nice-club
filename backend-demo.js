// Demo backend: same functions as backend-firebase.js, but stores everything
// in this browser's localStorage. Used automatically until firebase-config.js
// is filled in, so you can try the app (and show friends) before setup.

const KEY = "nice-club-demo-v3";
const CLUB = ["m1", "m2", "m3", "m4", "m5", "m6", "me"];

// A date N days from today at a given hour (local time), in milliseconds.
function at(daysFromNow, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

function seed() {
  const now = Date.now();
  const h = 3600 * 1000;
  return {
    user: null,
    // Whoever tries the demo gets to run the club.
    requests: [{ id: "r1", name: "Taylor", email: "taylor@example.com", verified: true, at: now - h }],
    reports: [{ id: "m1_w9", kind: "post", post: "w9", item: "w9", by: "m2", text: "Selling my old couch, my car and my roommate's bike. DM for prices!!!", from: "m1", at: now - 2 * h }],
    suggestions: [{ id: "s1", by: "m4", at: now - 20 * h, text: "A shared packing list for camping trips?" }],
    invites: [], removed: [],
    members: {
      m1: { uid: "m1", name: "Jess" },
      m2: { uid: "m2", name: "Marco" },
      m3: { uid: "m3", name: "Priya" },
      m4: { uid: "m4", name: "Dev" },
      m5: { uid: "m5", name: "Sam" },
      m6: { uid: "m6", name: "Alex" }
    },
    groups: {}, // uid → [{ id, name, memberIds }]
    plans: [
      { id: "p1", title: "Hike sometime this month?", details: "Thinking Multnomah Falls or Angel's Rest. Easy pace, coffee after.",
        when: "This month", minPeople: 4, status: "idea", audience: "everyone", visibleTo: [...CLUB],
        createdBy: "m1", createdAt: now - 5 * h, interested: ["m1", "m3", "m4"], comments: 3 },
      { id: "p2", title: "Board game night", details: "I'll bring Wingspan and snacks. Anyone want to host?",
        when: "This weekend", minPeople: 3, status: "idea", audience: "everyone", visibleTo: [...CLUB],
        createdBy: "m2", createdAt: now - 26 * h, interested: ["m2", "m5", "m1"], hosts: ["me"] },
      { id: "p3", title: "Taco crawl on Alberta St", details: "",
        when: "Sometime", minPeople: 4, status: "idea", audience: "everyone", visibleTo: [...CLUB],
        createdBy: "m5", createdAt: now - 3 * 24 * h, interested: ["m5"] },
      // Shared with Marco and Priya only — you should NOT see this one.
      { id: "p4", title: "Secret birthday plan for Patrick", details: "Shh.",
        when: "This month", minPeople: 2, status: "idea", audience: "people", visibleTo: ["m2", "m3"],
        createdBy: "m2", createdAt: now - 2 * h, interested: ["m2"] },
      // Shared with a few people including you, and in the time-poll stage.
      { id: "p5", title: "Coast weekend?", details: "Rent a place in Manzanita, split the cost.",
        when: "This month", minPeople: 3, status: "polling", audience: "people", visibleTo: ["m1", "me", "m4"],
        createdBy: "m1", createdAt: now - 30 * h, interested: ["m1", "m4"],
        location: "Manzanita", durationMins: 240,
        options: [{ id: "o1", startAt: at(11, 10) }, { id: "o2", startAt: at(18, 10) }, { id: "o3", startAt: at(25, 10) }],
        votes: { m1: ["o1", "o2"], m4: ["o2"] } },
      { id: "p6", title: "Trivia night", details: "Team name ideas welcome.",
        when: "This week", minPeople: 3, status: "scheduled", audience: "everyone", visibleTo: [...CLUB],
        createdBy: "m2", createdAt: now - 4 * 24 * h, interested: ["m2", "m5", "m1"],
        startAt: at(3, 19), durationMins: 120, location: "Migration Brewing, NE Glisan", options: [], votes: {} },
      { id: "p8", title: "D&D campaign", details: "New players welcome. We'll build characters the first night.",
        when: "", minPeople: 4, status: "scheduled", audience: "everyone", visibleTo: [...CLUB], repeat: "weekly",
        createdBy: "m4", createdAt: now - 10 * 24 * h, interested: ["m4", "m5", "m6", "m3"],
        startAt: at(-9, 18, 30), durationMins: 180, location: "Dev's place", options: [], votes: {} },
      { id: "p7", title: "Pumpkin carving", details: "",
        when: "This weekend", minPeople: 3, status: "scheduled", audience: "everyone", visibleTo: [...CLUB],
        createdBy: "m3", createdAt: now - 20 * 24 * h, interested: ["m3", "m1", "m6", "m4"],
        startAt: at(-14, 16), durationMins: 180, location: "Priya's place", options: [], votes: {}, nice: ["m1", "m6"] }
    ],
    wall: [
      { id: "w1", by: "m5", at: now - 3 * h, audience: "everyone", visibleTo: [...CLUB], comments: 2,
        latest: [{ by: "m2", text: "I've got a 6-foot one. Come by any time." }, { by: "m5", text: "You're the best. Saturday morning?" }],
        text: "Anyone have a ladder I could borrow this weekend? I'll pay you in cookies." },
      { id: "w2", by: "m3", at: now - 2 * 24 * h, audience: "everyone", visibleTo: [...CLUB], comments: 0,
        text: "The new noodle place on Division is so good. Go hungry." },
      { id: "w9", by: "m2", at: now - 3 * 24 * h, audience: "everyone", visibleTo: [...CLUB], comments: 0,
        text: "Selling my old couch, my car and my roommate's bike. DM for prices!!!" }
    ],
    comments: { // post id → newest first
      p1: [
        { id: "c3", by: "m3", at: now - 1 * h, text: "I can take three people in my car.", to: "c1", thread: "c1" },
        { id: "c2", by: "m1", at: now - 2 * h, text: "Sunday works. Angel's Rest then?", to: "c1", thread: "c1" },
        { id: "c1", by: "m4", at: now - 4 * h, text: "I'm free on Sundays. Can we go early to get parking?" }
      ],
      w1: [
        { id: "c5", by: "m5", at: now - 1 * h, text: "You're the best. Saturday morning?", to: "c4", thread: "c4" },
        { id: "c4", by: "m2", at: now - 2 * h, text: "I've got a 6-foot one. Come by any time." }
      ]
    }
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { wall: [], comments: {}, requests: [], reports: [], suggestions: [], invites: [], removed: [], ...JSON.parse(raw) };
  } catch (e) { /* storage blocked: fall through to fresh data */ }
  return seed();
}

export function createBackend() {
  let state = load();
  const listeners = { user: new Set(), members: new Set(), plans: new Set(), groups: new Set() };

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } };
  const canSee = (p, uid) => p.visibleTo.includes(uid);
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const emit = () => {
    save();
    listeners.user.forEach((cb) => cb(state.user));
    listeners.members.forEach((cb) => cb({ ...state.members }));
    listeners.plans.forEach(({ uid, cb }) =>
      cb(copy(state.plans.filter((p) => canSee(p, uid) && !isPast(p)).sort((a, b) => b.createdAt - a.createdAt))));
    listeners.groups.forEach(({ uid, cb }) => cb(copy(state.groups[uid] || [])));
  };
  const watch = (set, item) => { set.add(item); setTimeout(emit, 0); return () => set.delete(item); };
  const wait = () => new Promise((r) => setTimeout(r, 120));
  const isPast = (p) => (p.status === "scheduled" && p.repeat && p.repeat !== "none" ? p.until || Infinity : p.status === "scheduled" ? p.startAt + p.durationMins * 60000
    : p.status === "idea" ? p.activeUntil || Infinity : Infinity) < Date.now();
  // Demo photos stay in memory, so they're gone when the page is refreshed.
  const photos = {};              // planId → [{ id, by, thumb, url }]
  const photoWatchers = new Set();
  const reminders = new Set();
  let reminderWatcher = null;
  const emitPhotos = () => photoWatchers.forEach(({ planId, max, cb }) => cb((photos[planId] || []).slice(0, max)));
  // Comments and the wall
  const talkWatchers = new Set();
  const emitTalk = () => { save(); talkWatchers.forEach((send) => send()); };
  const watchTalk = (send) => { talkWatchers.add(send); setTimeout(send, 0); return () => talkWatchers.delete(send); };
  // An album's comments are kept apart from the ones on its event.
  const talkId = (kind, id) => (kind === "album" ? `album:${id}` : id);
  const recount = (id) => {
    const album = id.startsWith("album:");
    const post = state.plans.find((x) => x.id === id.replace("album:", "")) || state.wall.find((x) => x.id === id);
    const all = state.comments[id] || [], latest = all.slice(0, 2).reverse().map(({ by, text }) => ({ by, text }));
    if (post) Object.assign(post, album ? { albumComments: all.length, albumLatest: latest } : { comments: all.length, latest });
    emit(); emitTalk();
  };
  // Joining and running the club
  let membershipWatcher = null, peopleWatcher = null, wasIn;
  const emitPeople = () => {
    save();
    const me = state.user && membershipWatcher && !!state.members[state.user.uid];
    if (membershipWatcher && me !== wasIn) { wasIn = me; membershipWatcher(me ? copy(state.members[state.user.uid]) : null); }
    peopleWatcher?.(copy({ requests: state.requests, reports: state.reports, suggestions: state.suggestions, invites: state.invites, removed: state.removed }));
  };
  const drop = (list, ids) => { state[list] = state[list].filter((x) => !ids.includes(x.id)); };
  const plan = (id) => state.plans.find((x) => x.id === id);

  return {
    isDemo: true,

    onUser: (cb) => watch(listeners.user, cb),
    async signInWithGoogle() { await wait(); state.user = { uid: "me", name: "", email: "you@example.com" }; emit(); },
    async signInWithEmail(email) { await wait(); state.user = { uid: "me", name: "", email }; emit(); },
    async createAccount(name, email) { await wait(); state.user = { uid: "me", name, email }; emit(); },
    async resetPassword() { await wait(); },
    async signOut() { state.user = null; emit(); },

    watchMembership(uid, cb) { membershipWatcher = cb; wasIn = undefined; setTimeout(emitPeople, 120); return () => { membershipWatcher = null; }; },
    // In the demo, any invite code of the right length works.
    async checkDoor(uid, code) { await wait(); return { asked: false, removed: false, invited: code.length === 10 }; },
    async joinWithInvite(uid, name) { await wait(); state.members[uid] = { uid, name }; emit(); emitPeople(); },
    async askToJoin(uid, name) { await wait(); setTimeout(() => { state.members[uid] = { uid, name }; emit(); emitPeople(); }, 1500); },
    async report(uid, what, remove) {
      await wait();
      state.reports.push({ id: `${uid}_${what.item}`, ...what, from: uid, at: Date.now() });
      if (remove) await this.removeReported([`${uid}_${what.item}`]); else emitPeople();
    },
    async getOwners() { return ["me"]; },
    watchPeople(cb) { peopleWatcher = cb; setTimeout(emitPeople, 0); return () => { peopleWatcher = null; }; },
    async createInvite(uid, id, name) { await wait(); state.invites.unshift({ id, name, by: uid, at: Date.now(), expires: Date.now() + 30 * 86400000 }); emitPeople(); },
    async suggest(uid, text) { await wait(); state.suggestions.unshift({ id: "s" + Date.now(), by: uid, at: Date.now(), text }); emitPeople(); },
    async clearSuggestion(id) { drop("suggestions", [id]); emitPeople(); },
    async addPeople(planId, uids) { plan(planId).visibleTo.push(...uids); emit(); emitTalk(); },
    async cancelInvite(code) { drop("invites", [code]); emitPeople(); },
    async letIn(uid, name) { drop("requests", [uid]); drop("removed", [uid]); state.members[uid] = { uid, name }; emit(); emitPeople(); },
    async keepOut(uid, name) {
      drop("requests", [uid]); delete state.members[uid];
      state.removed.unshift({ id: uid, name, at: Date.now() });
      state.plans.forEach((p) => { p.interested = p.interested.filter((u) => u !== uid); });
      emit(); emitPeople();
    },
    async dismissReports(ids) { drop("reports", ids); emitPeople(); },
    async removeReported(ids) {
      const r = state.reports.find((x) => ids.includes(x.id));
      drop("reports", ids); emitPeople();
      if (r.kind === "plan") await this.deletePlan(r.post);
      else if (r.kind === "post") await this.deleteWallPost(r.post);
      else if (r.kind === "photo") await this.deletePhoto(r.post, r.item);
      else await this.deleteComment(r.kind, r.post, r.item);
    },
    async updateName(uid, name) { state.members[uid].name = name; emit(); },
    watchMembers: (cb) => watch(listeners.members, cb),

    watchGroups: (uid, cb) => watch(listeners.groups, { uid, cb }),
    async saveGroup(uid, name, memberIds) {
      (state.groups[uid] ||= []).push({ id: "g" + Date.now(), name, memberIds });
      state.groups[uid].sort((a, b) => a.name.localeCompare(b.name));
      emit();
    },
    async deleteGroup(uid, groupId) {
      state.groups[uid] = (state.groups[uid] || []).filter((g) => g.id !== groupId);
      emit();
    },

    watchPlans: (uid, cb) => watch(listeners.plans, { uid, cb }),
    async loadPastPlans(uid) {
      await wait();
      return { plans: copy(state.plans.filter((p) => canSee(p, uid) && isPast(p))), next: null };
    },
    async upgradeMyPlans() {},
    async createPlan(uid, { title, details, when, activeUntil, minPeople, audience, visibleTo, repeat, location, pic, hosts }) {
      await wait();
      state.plans.push({ id: "p" + Date.now(), title, details, when, activeUntil, minPeople, audience, visibleTo, repeat, location, pic, hosts,
        status: "idea", createdBy: uid, createdAt: Date.now(), interested: [uid] });
      emit();
    },
    async createPoll(uid, data) {
      await wait();
      state.plans.push({ id: "p" + Date.now(), when: "", minPeople: 2, ...data, status: "polling",
        votes: { [uid]: data.options.map((o) => o.id) }, createdBy: uid, createdAt: Date.now(), interested: [uid] });
      emit();
    },
    async reviveIdea(planId, { when, activeUntil }) { Object.assign(plan(planId), { when, activeUntil }); emit(); },
    async setHosts(planId, hosts) { const p = plan(planId); p.hosts = hosts; p.visibleTo = [...new Set([...p.visibleTo, ...hosts])]; emit(); },
    async stepDown(uid, planId) { const p = plan(planId); p.hosts = p.hosts.filter((u) => u !== uid); emit(); },
    async createEvent(uid, { title, details, startAt, durationMins, location, audience, visibleTo, repeat, pic, hosts }) {
      await wait();
      state.plans.push({ id: "p" + Date.now(), title, details, when: "", minPeople: 2, audience, visibleTo, repeat, pic, hosts,
        status: "scheduled", startAt, durationMins, location, options: [], votes: {},
        createdBy: uid, createdAt: Date.now(), interested: [uid] });
      emit();
    },
    async editEvent(planId, { title, details, startAt, durationMins, location, audience, visibleTo, repeat, pic }, dropped) {
      const p = plan(planId); if (!p) return;
      Object.assign(p, { title, details, startAt, durationMins, location, audience, visibleTo, ...(repeat ? { repeat } : {}), ...(pic ? { pic } : {}) });
      p.interested = p.interested.filter((u) => !dropped.includes(u));
      emit();
    },
    async editIdea(planId, changes, dropped) {
      const p = plan(planId); if (!p) return;
      Object.assign(p, changes);
      p.interested = p.interested.filter((u) => !dropped.includes(u));
      emit();
    },
    async setAnswer(uid, planId, answer) {
      const p = plan(planId); if (!p) return;
      p.interested = p.interested.filter((u) => u !== uid);
      p.declined = (p.declined || []).filter((u) => u !== uid);
      if (answer === "going") p.interested.push(uid);
      if (answer === "declined") p.declined.push(uid);
      emit();
    },
    async planIt(planId, { options, location, durationMins }) {
      const p = plan(planId); if (!p) return;
      Object.assign(p, options.length === 1
        ? { status: "scheduled", startAt: options[0].startAt, options: [], votes: {}, location, durationMins }
        : { status: "polling", options, votes: {}, location, durationMins });
      emit();
    },
    async vote(uid, planId, optionIds) {
      const p = plan(planId); if (!p) return;
      p.votes = { ...(p.votes || {}), [uid]: optionIds };
      emit();
    },
    async lockTime(planId, startAt, durationMins) {
      const p = plan(planId); if (!p) return;
      Object.assign(p, { status: "scheduled", startAt, durationMins });
      emit();
    },
    async setSkips(uid, planId, dates) { const p = plan(planId); p.skips = { ...(p.skips || {}), [uid]: dates }; emit(); },
    async cancelDates(planId, skipDates) { plan(planId).skipDates = skipDates; emit(); },
    async endSeries(planId) { plan(planId).until = Date.now(); emit(); },
    async deletePlan(planId) { delete state.comments[planId]; state.plans = state.plans.filter((x) => x.id !== planId); emit(); },

    watchPlan: (planId, cb) => watchTalk(() => { if (plan(planId)) cb(copy(plan(planId))); }),
    async getPlan(planId) { return plan(planId) ? copy(plan(planId)) : null; },

    watchComments: (kind, id, max, cb) => watchTalk(() => cb(copy((state.comments[talkId(kind, id)] || []).slice(0, max)))),
    async addComment(uid, kind, id, text, reply) {
      id = talkId(kind, id);
      (state.comments[id] ||= []).unshift({ id: "c" + Date.now(), by: uid, at: Date.now(), text, ...reply });
      recount(id);
    },
    async deleteComment(kind, id, commentId) {
      id = talkId(kind, id);
      state.comments[id] = state.comments[id].filter((c) => c.id !== commentId);
      recount(id);
    },
    watchWall: (uid, max, cb) => watchTalk(() =>
      cb(copy(state.wall.filter((w) => canSee(w, uid)).sort((a, b) => b.at - a.at).slice(0, max)))),
    async getWallPost(postId) { const w = state.wall.find((x) => x.id === postId); return w ? copy(w) : null; },
    async addWallPost(uid, { text, audience, visibleTo }) {
      state.wall.push({ id: "w" + Date.now(), by: uid, at: Date.now(), text, audience, visibleTo });
      emitTalk();
    },
    async deleteWallPost(postId) {
      delete state.comments[postId];
      state.wall = state.wall.filter((w) => w.id !== postId);
      emitTalk();
    },

    // Demo mode never sends real notifications; the buttons just switch.
    async enablePush() { await wait(); return "demo"; },
    async disablePush() {},
    watchReminders(uid, cb) { reminderWatcher = cb; setTimeout(() => cb(new Set(reminders)), 0); return () => { reminderWatcher = null; }; },
    async setReminder(uid, planId, on) { reminders[on ? "add" : "delete"](planId); reminderWatcher?.(new Set(reminders)); },

    async albumCover(planId) {
      await wait();
      const all = photos[planId] || [];
      return { n: all.length, thumbs: all.slice(0, 3).map((x) => x.thumb) };
    },
    async setNice(uid, planId, on) {
      const p = plan(planId);
      p.nice = (p.nice || []).filter((u) => u !== uid).concat(on ? uid : []);
      emit(); emitTalk();
    },
    watchPhotos(planId, max, cb) {
      const w = { planId, max, cb };
      photoWatchers.add(w); setTimeout(emitPhotos, 0);
      return () => photoWatchers.delete(w);
    },
    async addPhoto(uid, planId, { file, thumb }) {
      await wait();
      (photos[planId] ||= []).unshift({ id: "ph" + Date.now(), by: uid, thumb, url: URL.createObjectURL(file) });
      emitPhotos();
    },
    async photoUrl(planId, photoId) { return photos[planId].find((x) => x.id === photoId).url; },
    async deletePhoto(planId, photoId) {
      photos[planId] = photos[planId].filter((x) => x.id !== photoId); emitPhotos();
    },

    resetDemo() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } state = seed(); emit(); emitTalk(); emitPeople(); }
  };
}
