// Runs on Firebase, not on people's phones. Four jobs:
//  1. When an idea or event is posted, changed, or cancelled, tell the right people.
//  2. Once an hour, send "Remind me" reminders and let posters know about ideas
//     whose time passed.
//  3. When someone comments, tell whoever it's for and keep the comment count.
//  4. Tell the owner when someone asks to join, joins, reports
//     something or has an idea for the app.
//     Tidy up after someone is removed, and take down what the owner removes.
// What gets said, and to whom, is worked out in notify.js.

import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getMessaging } from "firebase-admin/messaging";
import { setGlobalOptions } from "firebase-functions/v2";
import { onDocumentWritten, onDocumentCreated, onDocumentDeleted } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { planMessages, commentMessages, doorMessages, reportMessages, suggestionMessages, loadMembers, send, hourly } from "./notify.js";

initializeApp();
const db = getFirestore();
// maxInstances keeps a runaway loop from running up a bill.
setGlobalOptions({ region: "us-west1", maxInstances: 2, memory: "256MiB" });

// "Everyone" is written out as everyone in the club when it's posted, so people
// who join later don't see it. The app does that; this fills in anyone it missed,
// such as when it was left open since before that was the rule.
async function fillEveryone(ref, post) {
  if (post.audience !== "everyone") return;
  const missing = [...(await loadMembers(db)).keys()].filter((uid) => !post.visibleTo.includes(uid));
  if (missing.length) await ref.update({ visibleTo: FieldValue.arrayUnion(...missing) }).catch((e) => { if (e.code !== 5) throw e; });
}
export const wallPosted = onDocumentCreated("wall/{postId}", (event) => fillEveryone(event.data.ref, event.data.data()));

export const planChanged = onDocumentWritten("plans/{planId}", async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  if (!before && after) await fillEveryone(event.data.after.ref, after);
  // Most writes are "I'm in" taps and votes: skip those before reading anything.
  if (!planMessages(event.params.planId, before, after, null).length) return;
  const members = await loadMembers(db);
  await send(db, getMessaging(), planMessages(event.params.planId, before, after, members));
});

// Comments on ideas and events, under albums, and replies on the wall. Keeps
// a count on the post, plus the last few words for the wall and albums, so the
// app can show them without loading every comment.
const TALK = {
  plans: { path: "plans/{id}/comments/{commentId}", summary: (n) => ({ comments: n }) },
  album: { path: "plans/{id}/album/{commentId}", summary: (n, latest) => ({ albumComments: n, albumLatest: latest }) },
  wall: { path: "wall/{id}/comments/{commentId}", summary: (n, latest) => ({ comments: n, latest }) }
};
const onComment = (kind) => onDocumentWritten(TALK[kind].path, async (event) => {
  const { before, after } = event.data;
  if (before.exists && after.exists) return;
  const comments = db.collection(event.document.split("/").slice(0, 3).join("/"));
  const post = comments.parent;
  try {
    // Counting again each time can't drift, even if Firebase runs this twice.
    await db.runTransaction(async (t) => {
      const n = (await t.get(comments.count())).data().count;
      const last = await t.get(comments.orderBy("at", "desc").limit(2));
      const latest = last.docs.reverse().map((d) => ({ by: d.get("by"), text: d.get("text").slice(0, 200) }));
      t.update(post, TALK[kind].summary(n, latest));
    });
  } catch (e) { if (e.code === 5) return; throw e; }   // the post itself was deleted
  if (!after.exists) return;
  const comment = after.data();
  const answered = comment.to ? (await comments.doc(comment.to).get()).data() : null;
  const messages = commentMessages(kind, post.id, (await post.get()).data(), comment, answered, await loadMembers(db));
  await send(db, getMessaging(), messages);
});
export const planComment = onComment("plans");
export const albumComment = onComment("album");
export const wallComment = onComment("wall");

// People coming and going.
const tellOwner = async (kind, uid, data) => {
  await send(db, getMessaging(), doorMessages(kind, uid, data, await loadOwners()));
};
const loadOwners = async () => (await db.doc("settings/admin").get()).get("uids") || [];
export const joinRequested = onDocumentCreated("requests/{uid}", (event) => tellOwner("asked", event.params.uid, event.data.data()));
export const memberJoined = onDocumentCreated("members/{uid}", (event) => tellOwner("joined", event.params.uid, event.data.data()));
export const memberRemoved = onDocumentDeleted("members/{uid}", async (event) => {
  const uid = event.params.uid, member = db.doc(`members/${uid}`);
  if ((await member.get()).exists) return;   // already let back in
  await Promise.all(["devices", "reminders"].map((name) => db.recursiveDelete(member.collection(name))));
  // Take them off guest lists for what's coming up. Things they posted stay.
  const now = Date.now(), plans = db.collection("plans");
  for (const list of ["interested", "visibleTo", "hosts"]) {
    const found = await plans.where(list, "array-contains", uid).get();
    await Promise.all(found.docs.filter((d) => d.get("createdBy") !== uid && (list !== "visibleTo" || d.get("audience") === "people") && !(d.get("activeUntil") < now))
      .map((d) => d.ref.update({ [list]: FieldValue.arrayRemove(uid) })));
  }
});

export const suggested = onDocumentCreated("suggestions/{id}", async (event) => {
  await send(db, getMessaging(), suggestionMessages(event.params.id, event.data.data(), await loadOwners(), await loadMembers(db)));
});

// Reports. The security rules only let the owner decide to remove something.
const REPORTED = {
  plan: (r) => `plans/${r.post}`, post: (r) => `wall/${r.post}`, photo: (r) => `plans/${r.post}/photos/${r.item}`,
  plans: (r) => `plans/${r.post}/comments/${r.item}`, album: (r) => `plans/${r.post}/album/${r.item}`, wall: (r) => `wall/${r.post}/comments/${r.item}`
};
export const reported = onDocumentWritten("reports/{id}", async (event) => {
  const { before, after } = event.data;
  if (!after.exists) return;
  const r = after.data();
  if (r.decision === "remove") {
    // The files first, so nothing is left behind if this has to run again.
    if (r.kind === "photo") await getStorage().bucket().file(`photos/${r.post}/${r.item}`).delete({ ignoreNotFound: true });
    if (r.kind === "plan") await getStorage().bucket().deleteFiles({ prefix: `photos/${r.post}/` });
    await db.recursiveDelete(db.doc(REPORTED[r.kind](r)));
    await after.ref.delete();
  } else if (!before.exists) {
    await send(db, getMessaging(), reportMessages(r, await loadOwners(), await loadMembers(db)));
  }
});

export const everyHour = onSchedule({ schedule: "every hour", timeZone: "America/Los_Angeles" }, async () => {
  await hourly(db, getMessaging(), Date.now());
});
