// Runs on Firebase, not on people's phones. Two jobs:
//  1. When an idea or event is posted, changed, or cancelled, tell the right people.
//  2. Once an hour, send "Remind me" reminders and let posters know about ideas
//     whose time passed.
// What gets said, and to whom, is worked out in notify.js.

import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { setGlobalOptions } from "firebase-functions/v2";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { planMessages, loadMembers, send, hourly } from "./notify.js";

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

export const everyHour = onSchedule({ schedule: "every hour", timeZone: "America/Los_Angeles" }, async () => {
  await hourly(db, getMessaging(), Date.now());
});
