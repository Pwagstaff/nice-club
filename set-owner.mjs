// Says who runs the club, by writing settings/admin. deploy.sh runs this in
// Google Cloud Shell, signed in as the owner of the Firebase project. It only
// asks the first time. To change it later, edit settings/admin in the console.
import { execSync } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";

const project = JSON.parse(readFileSync(new URL(".firebaserc", import.meta.url))).projects.default;
const emulator = process.env.FIRESTORE_EMULATOR_HOST;   // only for testing
const base = `${emulator ? `http://${emulator}` : "https://firestore.googleapis.com"}/v1/projects/${project}/databases/(default)/documents`;
const token = emulator ? "owner" : execSync("gcloud auth print-access-token", { stdio: ["inherit", "pipe", "inherit"] }).toString().trim();

async function call(path, options = {}) {
  const res = await fetch(`${base}/${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

const now = await call("settings/admin");
if (now?.fields?.uids?.arrayValue?.values?.length) process.exit(0);

const members = ((await call("members?pageSize=300"))?.documents || [])
  .map((d) => ({ uid: d.name.split("/").pop(), name: d.fields.name.stringValue, joined: d.fields.joinedAt?.timestampValue || "" }))
  .sort((a, b) => a.joined.localeCompare(b.joined));
if (!members.length) { console.log("Nobody has joined yet."); process.exit(1); }

console.log("\nWho runs the club? That person can approve and remove people.");
members.forEach((m, i) => console.log(`  ${i + 1}. ${m.name}`));
const ask = createInterface({ input: process.stdin, output: process.stdout, prompt: "Type your number and press Enter: " });
let me;
ask.prompt();
for await (const line of ask) {
  me = members[Number(line.trim()) - 1];
  if (me) break;
  ask.prompt();
}
if (!me) process.exit(1);
await call("settings/admin", { method: "PATCH", body: JSON.stringify({ fields: { uids: { arrayValue: { values: [{ stringValue: me.uid }] } } } }) });
console.log(`Got it: ${me.name} runs the club.`);
