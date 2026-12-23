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
  onSnapshot, serverTimestamp, arrayUnion, arrayRemove
} = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);

export function createBackend(config) {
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
    async getMembership(uid) {
      const snap = await getDoc(doc(db, "members", uid));
      return snap.exists() ? { uid, ...snap.data() } : null;
    },
    async joinClub(uid, name, inviteCode) {
      await setDoc(doc(db, "members", uid), { name, inviteCode, joinedAt: serverTimestamp() });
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
    // Two listeners: ideas for everyone, plus ideas shared with me. Merged here.
    watchPlans(uid, cb, onError) {
      const col = collection(db, "plans");
      let a = [], b = [];
      const send = () => {
        const byId = new Map();
        [...a, ...b].forEach((p) => byId.set(p.id, p));
        cb([...byId.values()].sort((x, y) => y.createdAt - x.createdAt));
      };
      const u1 = onSnapshot(query(col, where("audience", "==", "everyone")),
        (s) => { a = s.docs.map(planFrom); send(); }, onError);
      const u2 = onSnapshot(query(col, where("visibleTo", "array-contains", uid)),
        (s) => { b = s.docs.map(planFrom); send(); }, onError);
      return () => { u1(); u2(); };
    },
    async createPlan(uid, { title, details, when, minPeople, audience, visibleTo }) {
      await addDoc(collection(db, "plans"), {
        title, details, when, minPeople, audience, visibleTo,
        status: "idea",
        createdBy: uid,
        createdAt: serverTimestamp(),
        interested: [uid]
      });
    },
    // An event posted directly, without starting as an idea.
    async createEvent(uid, { title, details, startAt, durationMins, location, audience, visibleTo }) {
      await addDoc(collection(db, "plans"), {
        title, details, startAt, durationMins, location, audience, visibleTo,
        when: "", minPeople: 2,
        status: "scheduled",
        createdBy: uid,
        createdAt: serverTimestamp(),
        interested: [uid]
      });
    },
    // dropped: people who were going but are no longer invited.
    async editEvent(planId, { title, details, startAt, durationMins, location, audience, visibleTo }, dropped) {
      const data = { title, details, startAt, durationMins, location, audience, visibleTo };
      if (dropped.length) data.interested = arrayRemove(...dropped);
      await updateDoc(doc(db, "plans", planId), data);
    },
    async setIn(uid, planId, isIn) {
      await updateDoc(doc(db, "plans", planId), {
        interested: isIn ? arrayUnion(uid) : arrayRemove(uid)
      });
    },
    async planIt(planId, { options, location, durationMins }) {
      const data = options.length === 1
        ? { status: "scheduled", startAt: options[0].startAt, options: [], votes: {}, location, durationMins }
        : { status: "polling", options, votes: {}, location, durationMins };
      await updateDoc(doc(db, "plans", planId), data);
    },
    async vote(uid, planId, optionIds) {
      await updateDoc(doc(db, "plans", planId), { [`votes.${uid}`]: optionIds });
    },
    async lockTime(planId, startAt) {
      await updateDoc(doc(db, "plans", planId), { status: "scheduled", startAt });
    },
    async deletePlan(planId) {
      await deleteDoc(doc(db, "plans", planId));
    }
  };
}
