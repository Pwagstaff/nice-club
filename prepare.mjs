// Gets the database ready. deploy.sh runs this in Google Cloud Shell, signed in
// as the owner of the Firebase project.
//   node prepare.mjs posts   Once, before the rules change: lists today's members
//                            on every "Everyone" post, so they keep seeing it and
//                            people who join later don't.
//   node prepare.mjs owner   Asks who runs the club and saves it in settings/admin.
//                            Only asks the first time.
import { execSync } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";

const project = JSON.parse(readFileSync(new URL(".firebaserc", import.meta.url))).projects.default;
const emulator = process.env.FIRESTORE_EMULATOR_HOST;   // only for testing
const base = `${emulator ? `http://${emulator}` : "https://firestore.googleapis.com"}/v1/projects/${project}/databases/(default)/documents`;
const token = emulator ? "owner" : execSync("gcloud auth print-access-token", { stdio: ["inherit", "pipe", "inherit"] }).toString().trim();

async function call(path, options = {}) {
  const res = await fetch(path.startsWith(":") ? base + path : `${base}/${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

const strings = (list) => ({ arrayValue: { values: list.map((stringValue) => ({ stringValue })) } });
const members = ((await call("members?pageSize=300"))?.documents || [])
  .map((d) => ({ uid: d.name.split("/").pop(), name: d.fields.name.stringValue, joined: d.fields.joinedAt?.timestampValue || "" }))
  .sort((a, b) => a.joined.localeCompare(b.joined));

async function posts() {
  if ((await call("settings/setup"))?.fields?.grandfathered) return;
  let n = 0;
  for (const collectionId of ["plans", "wall"]) {
    const found = await call(":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId }], select: { fields: [{ fieldPath: "visibleTo" }] },
      where: { fieldFilter: { field: { fieldPath: "audience" }, op: "EQUAL", value: { stringValue: "everyone" } } }
    } }) });
    for (const { document: d } of found.filter((x) => x.document)) {
      const already = (d.fields.visibleTo?.arrayValue.values || []).map((v) => v.stringValue);
      await call(`${collectionId}/${d.name.split("/").pop()}?updateMask.fieldPaths=visibleTo&currentDocument.exists=true`, { method: "PATCH",
        body: JSON.stringify({ fields: { visibleTo: strings([...new Set([...already, ...members.map((m) => m.uid)])]) } }) });
      n++;
    }
  }
  await call("settings/setup", { method: "PATCH", body: JSON.stringify({ fields: { grandfathered: { booleanValue: true } } }) });
  console.log(`${n} earlier posts stay visible to the ${members.length} people in the club now.`);
}

async function owner() {
  if ((await call("settings/admin"))?.fields?.uids?.arrayValue?.values?.length) return;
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
  await call("settings/admin", { method: "PATCH", body: JSON.stringify({ fields: { uids: strings([me.uid]) } }) });
  console.log(`Got it: ${me.name} runs the club.`);
}

await { posts, owner }[process.argv[2]]();
process.exit(0);
