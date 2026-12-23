// Real backend: Firebase Authentication + Cloud Firestore (free Spark plan).
// app.js only talks to the functions returned by createBackend(), so the
// demo backend (backend-demo.js) can stand in for this one.

const V = "13.4.0";
const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
const {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile,
  sendPasswordResetEmail, signOut
} = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
const {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where,
  onSnapshot, serverTimestamp, arrayUnion, arrayRemove, getDocs, getCountFromServer, orderBy, limit, startAfter,
  runTransaction, writeBatch, getDocFromServer
} = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);

// Every plan has activeUntil, so past events and old ideas don't have to be
// loaded until someone asks for them: when an event ends, when an idea's time
// is over (worked out in app.js), or OPEN while a time is being picked.
const OPEN = 9000000000000000;
// A repeating event stays current until its poster ends the series.
const isSeries = (repeat) => !!repeat && repeat !== "none";
const endsAt = (startAt, durationMins, repeat) => (isSeries(repeat) ? OPEN : startAt + durationMins * 60000);
const PAST_PAGE = 20;
const INVITE_DAYS = 30;
const DAILY_PHOTOS = 50;   // also enforced in firestore.rules

export function createBackend(config, pushKey) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // Offline cache: the app opens instantly and works with a spotty connection.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });

  const toUser = (u) => u && { uid: u.uid, name: u.displayName || "", email: u.email || "" };
  const toMillis = (ts) => (ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now());
  const planFrom = (d) => {
    const data = d.data({ serverTimestamps: "estimate" });
    return { id: d.id, ...data, createdAt: toMillis(data.createdAt) };
  };
  const plansCol = collection(db, "plans");
  const wallCol = collection(db, "wall");
  const wordsFrom = (d) => {
    const data = d.data({ serverTimestamps: "estimate" });
    return { id: d.id, ...data, at: toMillis(data.at) };
  };
  // Comments sit under what they're about. kind: "plans", "wall", or "album"
  // (under an event's photos).
  const commentsCol = (kind, id) => (kind === "album" ? collection(db, "plans", id, "album") : collection(db, kind, id, "comments"));
  async function deleteComments(kind, id) {
    const all = await getDocs(commentsCol(kind, id));
    await Promise.all(all.docs.map((d) => deleteDoc(d.ref)));
  }
  // Ideas for everyone, plus ideas shared with me. Always asked as two questions.
  const feeds = (uid) => [where("audience", "==", "everyone"), where("visibleTo", "array-contains", uid)];
  // Version 13's rules only answer the second one, which by then has everything.
  const retired = (i, e) => i === 0 && e.code === "permission-denied";

  // Photo files live in Firebase Storage, loaded only when an album needs it.
  let storageKit;
  const storage = () => (storageKit ||= import(`https://www.gstatic.com/firebasejs/${V}/firebase-storage.js`)
    .then((m) => ({ ...m, st: m.getStorage(app) })));
  const photoFile = (kit, planId, photoId) => kit.ref(kit.st, `photos/${planId}/${photoId}`);
  async function deletePhoto(planId, photoId) {
    const kit = await storage();
    try { await kit.deleteObject(photoFile(kit, planId, photoId)); }
    catch (e) { if (e.code !== "storage/object-not-found") throw e; }
    await deleteDoc(doc(db, "plans", planId, "photos", photoId));
  }

  // Notifications: this phone's address, saved privately under the member.
  let pushKit;
  const push = () => (pushKit ||= import(`https://www.gstatic.com/firebasejs/${V}/firebase-messaging.js`)
    .then((m) => ({ ...m, ms: m.getMessaging(app) })));

  return {
    isDemo: false,

    // ── Accounts ──
    onUser(cb) {
      return onAuthStateChanged(auth, (u) => cb(toUser(u)));
    },
    async signInWithGoogle() {
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    async signInWithEmail(email, password) {
      await signInWithEmailAndPassword(auth, email, password);
    },
    async createAccount(name, email, password) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, email);
    },
    async signOut() {
      await signOut(auth);
    },

    // ── Club membership ──
    // Says so whenever this account becomes a member or stops being one.
    watchMembership(uid, cb, onError) {
      let was;
      return onSnapshot(doc(db, "members", uid), { includeMetadataChanges: true }, (s) => {
        // Wait for Firebase to confirm: not a join that's still on its way, or
        // "no such member" from a phone that's offline.
        if (s.metadata.hasPendingWrites || (!s.exists() && s.metadata.fromCache)) return;
        if (was === s.exists()) return;
        was = s.exists();
        cb(was ? { uid, ...s.data() } : null);
      }, onError);
    },
    // For someone who isn't a member: did they ask, were they removed, and is their invite good?
    async checkDoor(uid, code) {
      const [asked, removed, invite] = await Promise.all([
        getDocFromServer(doc(db, "requests", uid)), getDocFromServer(doc(db, "removed", uid)),
        code ? getDocFromServer(doc(db, "invites", code)) : null
      ]);
      const inv = invite?.exists() ? invite.data() : null;
      return { asked: asked.exists(), removed: removed.exists(),
        invited: !!inv && !inv.usedBy && inv.expires.toMillis() > Date.now() };
    },
    async joinWithInvite(uid, name, code) {
      const batch = writeBatch(db);
      batch.set(doc(db, "members", uid), { name, invite: code, joinedAt: serverTimestamp() });
      batch.update(doc(db, "invites", code), { usedBy: uid, usedAt: serverTimestamp() });
      await batch.commit();
    },
    async askToJoin(uid, name) {
      const { claims } = await auth.currentUser.getIdTokenResult();
      await setDoc(doc(db, "requests", uid), { name, email: claims.email || "", verified: claims.email_verified || false, at: serverTimestamp() });
    },

    // what: { kind, post, item, by, text or thumb }. remove: the owner taking it down right away.
    async report(uid, what, remove) {
      await setDoc(doc(db, "reports", `${uid}_${what.item}`), { ...what, from: uid, at: serverTimestamp(), ...(remove ? { decision: "remove" } : {}) });
    },

    // ── Running the club (only the owner is allowed to) ──
    async getOwners() {
      const s = await getDoc(doc(db, "settings", "admin"));
      return s.exists() ? s.data().uids : [];
    },
    // Calls back with requests, reports, open invites and removed people, newest first.
    watchPeople(cb, onError) {
      const lists = { requests: [], reports: [], invites: [], removed: [] };
      const stops = Object.keys(lists).map((name) => onSnapshot(query(collection(db, name), orderBy("at", "desc")), (s) => {
        lists[name] = s.docs.map(wordsFrom);
        cb({ ...lists, reports: lists.reports.filter((r) => !r.decision), invites: lists.invites.filter((i) => !i.usedBy).map((i) => ({ ...i, expires: toMillis(i.expires) })) });
      }, onError));
      return () => stops.forEach((stop) => stop());
    },
    async createInvite(uid, code, name) {
      await setDoc(doc(db, "invites", code), { name, by: uid, at: serverTimestamp(), expires: new Date(Date.now() + INVITE_DAYS * 86400000) });
    },
    async cancelInvite(code) {
      await deleteDoc(doc(db, "invites", code));
    },
    // "Remove it" is carried out by functions/, which can reach everything.
    async removeReported(ids) {
      await Promise.all(ids.map((id) => updateDoc(doc(db, "reports", id), { decision: "remove" })));
    },
    async dismissReports(ids) {
      await Promise.all(ids.map((id) => deleteDoc(doc(db, "reports", id))));
    },
    // For someone who asked, or someone being let back in.
    async letIn(uid, name) {
      const batch = writeBatch(db);
      batch.set(doc(db, "members", uid), { name, joinedAt: serverTimestamp() });
      batch.delete(doc(db, "requests", uid));
      batch.delete(doc(db, "removed", uid));
      await batch.commit();
    },
    // Removes a member, or turns down a request. Either way they can't come back by themselves.
    async keepOut(uid, name) {
      const batch = writeBatch(db);
      batch.set(doc(db, "removed", uid), { name, at: serverTimestamp() });
      batch.delete(doc(db, "requests", uid));
      batch.delete(doc(db, "members", uid));
      await batch.commit();
    },
    async updateName(uid, name) {
      await updateDoc(doc(db, "members", uid), { name });
    },
    watchMembers(cb) {
      return onSnapshot(collection(db, "members"), (snap) => {
        const members = {};
        snap.forEach((d) => { members[d.id] = { uid: d.id, name: d.data().name }; });
        cb(members);
      });
    },

    // ── Personal groups (only the owner can see them) ──
    watchGroups(uid, cb) {
      return onSnapshot(collection(db, "members", uid, "groups"), (snap) => {
        cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name)));
      });
    },
    async saveGroup(uid, name, memberIds) {
      await addDoc(collection(db, "members", uid, "groups"), { name, memberIds });
    },
    async deleteGroup(uid, groupId) {
      await deleteDoc(doc(db, "members", uid, "groups", groupId));
    },

    // ── Plans (idea → poll → scheduled event) ──
    // Only current ones: ideas, polls, and events that haven't ended.
    watchPlans(uid, cb, onError) {
      const now = Date.now();
      const parts = [[], []], stops = [];
      const send = () => {
        const byId = new Map(parts.flat().map((p) => [p.id, p]));
        cb([...byId.values()].sort((x, y) => y.createdAt - x.createdAt));
      };
      feeds(uid).forEach((feed, i) => {
        const listen = (q, onFail) => {
          stops[i] = onSnapshot(q, (s) => { parts[i] = s.docs.map(planFrom); send(); }, onFail);
        };
        listen(query(plansCol, feed, where("activeUntil", ">=", now), orderBy("activeUntil", "desc")), (e) => {
          // The index from SETUP.md isn't ready yet: load everything instead.
          if (e.code === "failed-precondition") listen(query(plansCol, feed), onError);
          else if (retired(i, e)) { parts[i] = []; send(); }
          else onError(e);
        });
      });
      return () => stops.forEach((stop) => stop());
    },
    // Past events and old ideas, newest first, a page at a time. Pass back "next" to get more.
    async loadPastPlans(uid, next) {
      const from = next || { before: Date.now(), last: [null, null], done: [false, false] };
      const page = { before: from.before, last: [...from.last], done: [...from.done] };
      const plans = new Map();
      await Promise.all(feeds(uid).map(async (feed, i) => {
        if (from.done[i]) return;
        const s = await getDocs(query(plansCol, feed, where("activeUntil", "<", from.before),
          orderBy("activeUntil", "desc"), ...(from.last[i] ? [startAfter(from.last[i])] : []), limit(PAST_PAGE))).catch((e) => {
          if (retired(i, e)) return { docs: [], size: 0 };
          throw e;
        });
        s.docs.forEach((d) => plans.set(d.id, planFrom(d)));
        page.done[i] = s.size < PAST_PAGE;
        if (s.size) page.last[i] = s.docs[s.size - 1];
      }));
      return { plans: [...plans.values()], next: page.done.every(Boolean) ? null : page };
    },
    // Posts made before activeUntil existed: fill it in on the ones I posted.
    async upgradeMyPlans(uid, ideaEnd) {
      const s = await getDocs(query(plansCol, feeds(uid)[1]));
      const old = s.docs.map(planFrom).filter((p) => p.createdBy === uid
        && (!p.activeUntil || (p.status === "idea" && p.activeUntil === OPEN)));
      for (const p of old) {
        await updateDoc(doc(db, "plans", p.id), {
          activeUntil: p.status === "scheduled" ? endsAt(p.startAt, p.durationMins, p.repeat)
            : p.status === "idea" ? ideaEnd(p) : OPEN
        });
      }
    },
    async createPlan(uid, { title, details, when, activeUntil, minPeople, audience, visibleTo, repeat, location, pic }) {
      await addDoc(plansCol, {
        title, details, when, minPeople, audience, visibleTo, location, pic,
        status: "idea", activeUntil, ...(isSeries(repeat) ? { repeat } : {}),
        createdBy: uid,
        createdAt: serverTimestamp(),
        interested: [uid]
      });
    },
    // Dates to vote on. The poster can make all of them.
    async createPoll(uid, { title, details, options, durationMins, location, audience, visibleTo, pic }) {
      await addDoc(plansCol, {
        title, details, options, durationMins, location, audience, visibleTo, pic,
        when: "", minPeople: 2,
        status: "polling", activeUntil: OPEN, votes: { [uid]: options.map((o) => o.id) },
        createdBy: uid,
        createdAt: serverTimestamp(),
        interested: [uid]
      });
    },
    // Give an old idea a new "when".
    async reviveIdea(planId, { when, activeUntil }) {
      await updateDoc(doc(db, "plans", planId), { when, activeUntil });
    },
    // An event posted directly, without starting as an idea.
    async createEvent(uid, { title, details, startAt, durationMins, location, audience, visibleTo, repeat, pic }) {
      await addDoc(plansCol, {
        title, details, startAt, durationMins, location, audience, visibleTo, pic,
        when: "", minPeople: 2,
        status: "scheduled", activeUntil: endsAt(startAt, durationMins, repeat), ...(isSeries(repeat) ? { repeat } : {}),
        createdBy: uid,
        createdAt: serverTimestamp(),
        interested: [uid]
      });
    },
    // dropped: people who were going but are no longer invited.
    async editEvent(planId, { title, details, startAt, durationMins, location, audience, visibleTo, repeat, pic }, dropped) {
      const data = { title, details, startAt, durationMins, location, audience, visibleTo, ...(pic ? { pic } : {}),
        activeUntil: endsAt(startAt, durationMins, repeat), ...(repeat ? { repeat } : {}) };
      if (dropped.length) data.interested = arrayRemove(...dropped);
      await updateDoc(doc(db, "plans", planId), data);
    },
    // answer: "going", "declined", or null for no answer. Declining never hides the plan.
    async setAnswer(uid, planId, answer) {
      await updateDoc(doc(db, "plans", planId), {
        interested: answer === "going" ? arrayUnion(uid) : arrayRemove(uid),
        declined: answer === "declined" ? arrayUnion(uid) : arrayRemove(uid)
      });
    },
    async planIt(planId, { options, location, durationMins, repeat }) {
      const data = options.length === 1
        ? { status: "scheduled", startAt: options[0].startAt, options: [], votes: {}, location, durationMins,
            activeUntil: endsAt(options[0].startAt, durationMins, repeat) }
        : { status: "polling", options, votes: {}, location, durationMins, activeUntil: OPEN };
      await updateDoc(doc(db, "plans", planId), data);
    },
    async vote(uid, planId, optionIds) {
      await updateDoc(doc(db, "plans", planId), { [`votes.${uid}`]: optionIds });
    },
    async lockTime(planId, startAt, durationMins, repeat) {
      await updateDoc(doc(db, "plans", planId), {
        status: "scheduled", startAt, durationMins, activeUntil: endsAt(startAt, durationMins, repeat)
      });
    },
    // ── Repeating events ──
    // dates: every date of this series I'm skipping (start times).
    async setSkips(uid, planId, dates) {
      await updateDoc(doc(db, "plans", planId), { [`skips.${uid}`]: dates });
    },
    // The poster cancels single dates, or ends the series now and keeps its past.
    async cancelDates(planId, skipDates) {
      await updateDoc(doc(db, "plans", planId), { skipDates });
    },
    async endSeries(planId) {
      const now = Date.now();
      await updateDoc(doc(db, "plans", planId), { until: now, activeUntil: now });
    },
    async deletePlan(planId) {
      const photos = await getDocs(collection(db, "plans", planId, "photos"));
      for (const d of photos.docs) await deletePhoto(planId, d.id);
      await deleteComments("plans", planId);
      await deleteComments("album", planId);
      await deleteDoc(doc(db, "plans", planId));
    },

    // One plan by id, for opening a notification. Null if it's gone or not for me.
    async getPlan(planId) {
      try { const s = await getDoc(doc(db, "plans", planId)); return s.exists() ? planFrom(s) : null; }
      catch (e) { if (e.code === "permission-denied") return null; throw e; }
    },

    // Follow one plan that isn't in the live list, such as a past event.
    watchPlan(planId, cb) {
      return onSnapshot(doc(db, "plans", planId), (s) => { if (s.exists()) cb(planFrom(s)); }, () => { /* no longer for me */ });
    },

    // ── Comments, on ideas, events and wall posts ──
    // The newest "max", newest first. How many there are is kept on the post
    // itself (its "comments" or "albumComments" number) by the functions.
    watchComments(kind, id, max, cb, onError) {
      return onSnapshot(query(commentsCol(kind, id), orderBy("at", "desc"), limit(max)),
        (s) => cb(s.docs.map(wordsFrom)), onError);
    },
    // reply: { to, thread } when answering a comment.
    async addComment(uid, kind, id, text, reply) {
      await addDoc(commentsCol(kind, id), { by: uid, at: serverTimestamp(), text, ...reply });
    },
    async deleteComment(kind, id, commentId) {
      await deleteDoc(doc(commentsCol(kind, id), commentId));
    },

    // ── The wall ──
    watchWall(uid, max, cb, onError) {
      const parts = [[], []], stops = [];
      const send = () => {
        const byId = new Map(parts.flat().map((p) => [p.id, p]));
        cb([...byId.values()].sort((x, y) => y.at - x.at).slice(0, max));
      };
      feeds(uid).forEach((feed, i) => {
        const listen = (q, onFail) => {
          stops[i] = onSnapshot(q, (s) => { parts[i] = s.docs.map(wordsFrom); send(); }, onFail);
        };
        listen(query(wallCol, feed, orderBy("at", "desc"), limit(max)), (e) => {
          // The index isn't ready yet: load everything instead.
          if (e.code === "failed-precondition") listen(query(wallCol, feed), onError);
          else if (retired(i, e)) { parts[i] = []; send(); }
          else onError(e);
        });
      });
      return () => stops.forEach((stop) => stop());
    },
    async getWallPost(postId) {
      try { const s = await getDoc(doc(db, "wall", postId)); return s.exists() ? wordsFrom(s) : null; }
      catch (e) { if (e.code === "permission-denied") return null; throw e; }
    },
    // audience: "everyone" for now. visibleTo: always includes the writer.
    async addWallPost(uid, { text, audience, visibleTo }) {
      await addDoc(wallCol, { by: uid, at: serverTimestamp(), text, audience, visibleTo });
    },
    async deleteWallPost(postId) {
      await deleteComments("wall", postId);
      await deleteDoc(doc(db, "wall", postId));
    },

    // ── Notifications ──
    // Returns this phone's address. known: the one saved last time, to skip a repeat save.
    async enablePush(uid, known) {
      const kit = await push();
      const token = await kit.getToken(kit.ms, { vapidKey: pushKey, serviceWorkerRegistration: await navigator.serviceWorker.ready });
      if (token !== known) {
        await setDoc(doc(db, "members", uid, "devices", token), { at: serverTimestamp() });
        if (known) await deleteDoc(doc(db, "members", uid, "devices", known));
      }
      return token;
    },
    async disablePush(uid, token) {
      await deleteDoc(doc(db, "members", uid, "devices", token));
      const kit = await push();
      await kit.deleteToken(kit.ms);
    },
    watchReminders(uid, cb) {
      return onSnapshot(collection(db, "members", uid, "reminders"), (s) => cb(new Set(s.docs.map((d) => d.id))));
    },
    async setReminder(uid, planId, on) {
      const ref = doc(db, "members", uid, "reminders", planId);
      await (on ? setDoc(ref, { at: serverTimestamp() }) : deleteDoc(ref));
    },

    // ── Photo albums ──
    // The newest few photos and how many there are, for the list of albums.
    async albumCover(planId) {
      const photos = collection(db, "plans", planId, "photos");
      const [count, s] = await Promise.all([getCountFromServer(photos), getDocs(query(photos, orderBy("at", "desc"), limit(3)))]);
      return { n: count.data().count, thumbs: s.docs.map((d) => d.data().thumb) };
    },
    // "This is nice"
    async setNice(uid, planId, on) {
      await updateDoc(doc(db, "plans", planId), { nice: on ? arrayUnion(uid) : arrayRemove(uid) });
    },
    watchPhotos(planId, max, cb, onError) {
      return onSnapshot(query(collection(db, "plans", planId, "photos"), orderBy("at", "desc"), limit(max)),
        (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))), onError);
    },
    // file: a JPEG already shrunk by the app. thumb: a small preview (data URL).
    async addPhoto(uid, planId, { file, thumb }) {
      const photoRef = doc(collection(db, "plans", planId, "photos"));
      const counterRef = doc(db, "uploads", uid);
      await runTransaction(db, async (t) => {
        const snap = await t.get(counterRef);
        const c = snap.exists() ? snap.data() : null;
        const fresh = !c || Date.now() - c.start.toMillis() >= 24 * 3600 * 1000;
        if (!fresh && c.count >= DAILY_PHOTOS) throw Object.assign(new Error("photo-limit"), { code: "photo-limit" });
        t.set(counterRef, {
          start: fresh ? serverTimestamp() : c.start, count: fresh ? 1 : c.count + 1,
          lastId: photoRef.id, lastAt: serverTimestamp()
        });
        t.set(photoRef, { by: uid, at: serverTimestamp(), thumb });
      });
      try {
        const kit = await storage();
        await kit.uploadBytes(photoFile(kit, planId, photoRef.id), file,
          { contentType: "image/jpeg", cacheControl: "private, max-age=31536000" });
      } catch (e) {
        await deleteDoc(photoRef).catch(() => {});
        throw e;
      }
    },
    async photoUrl(planId, photoId) {
      const kit = await storage();
      return kit.getDownloadURL(photoFile(kit, planId, photoId));
    },
    deletePhoto
  };
}
