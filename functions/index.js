// Runs on Firebase, not on people's phones. Three jobs:
//  1. When an idea or event is posted, changed, or cancelled, tell the right people.
//  2. Once an hour, send "Remind me" reminders and let posters know about ideas
//     whose time passed.
//  3. When someone comments, tell whoever it's for and keep the comment count.
// What gets said, and to whom, is worked out in notify.js.

import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { setGlobalOptions } from "firebase-functions/v2";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { planMessages, commentMessages, loadMembers, send, hourly } from "./notify.js";

initializeApp();
const db = getFirestore();
// maxInstances keeps a runaway loop from running up a bill.
setGlobalOptions({ region: "us-west1", maxInstances: 2, memory: "256MiB" });

export const planChanged = onDocumentWritten("plans/{planId}", async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  // Most writes are "I'm in" taps and votes: skip those before reading anything.
  if (!planMessages(event.params.planId, before, after, null).length) return;
  const members = await loadMembers(db);
  await send(db, getMessaging(), planMessages(event.params.planId, before, after, members));
});

// Comments on ideas and events, and replies on the wall.
const onComment = (kind) => onDocumentWritten(`${kind}/{id}/comments/{commentId}`, async (event) => {
  const { before, after } = event.data;
  if (before.exists && after.exists) return;
  const post = db.doc(`${kind}/${event.params.id}`);
  // Counting again each time can't drift, even if Firebase runs this twice.
  try {
    await db.runTransaction(async (t) => {
      const n = (await t.get(post.collection("comments").count())).data().count;
      t.update(post, { comments: n });
    });
  }
  catch (e) { if (e.code === 5) return; throw e; }   // the post itself was deleted
  if (!after.exists) return;
  const comment = after.data();
  const answered = comment.to ? (await post.collection("comments").doc(comment.to).get()).data() : null;
  const messages = commentMessages(kind, post.id, (await post.get()).data(), comment, answered, await loadMembers(db));
  await send(db, getMessaging(), messages);
});
export const planComment = onComment("plans");
export const wallComment = onComment("wall");

export const everyHour = onSchedule({ schedule: "every hour", timeZone: "America/Los_Angeles" }, async () => {
  await hourly(db, getMessaging(), Date.now());
});
