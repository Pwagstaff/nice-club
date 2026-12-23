# This Is Nice Social Club — setup guide

About 30–40 minutes, all in a web browser. **Everything here is free, and Firebase won't ask for a credit card** (the free "Spark" plan).

---

## Step 1 — Put the app on GitHub Pages (and try the demo)

1. On GitHub, create a new **public** repository named `nice-club`.
2. Click **Add file → Upload files**. Drag in **everything from the `nice-club` folder**, including the `icons` folder. Click **Commit changes**.
   - Check that `index.html` is at the top level of the repo, not inside another folder.
3. Go to **Settings → Pages**. Under "Build and deployment", set **Source: Deploy from a branch**, **Branch: main**, **folder: / (root)**, then **Save**.
4. Wait a minute or two, then open `https://YOUR-GITHUB-USERNAME.github.io/nice-club/`.

You're now in **demo mode**: sign in with any email, use invite code **`nice`**, and click around. In demo mode, data only lives on the phone or computer you're using.

---

## Step 2 — Create a Firebase project

1. Go to **console.firebase.google.com** and sign in with your Google account.
2. Click **Create a project** (or **Add project**). Name it `nice-club`.
3. When it asks about Google Analytics, **turn it off** (you don't need it). Click **Create project**.

Your project starts on the **Spark (free) plan**. Leave it there for now.

---

## Step 3 — Connect the app to Firebase

1. On the project's home page, click the **Web** icon (`</>`) to add a web app.
2. Nickname: `nice-club-web`. **Don't** tick "Also set up Firebase Hosting." Click **Register app**.
3. Firebase shows a code block containing `const firebaseConfig = { ... }`. Keep that page open.
4. In your GitHub repo, open **`firebase-config.js`** and click the **pencil** (Edit).
5. Replace the values inside `export const firebaseConfig = { ... }` with yours: `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`. Keep the words `export const` at the start.
6. Click **Commit changes**.

> Is it safe to post these keys on GitHub? Yes. These values only identify your project. What protects your data is the security rules you'll add in Step 5.

---

## Step 4 — Turn on sign-in

1. In Firebase, go to **Build → Authentication → Get started**.
2. On the **Sign-in method** tab:
   - Click **Email/Password**, turn on the first switch (*not* "Email link"), and **Save**.
   - Click **Add new provider → Google**, turn it on, pick your email as the support email, and **Save**.
3. Go to the **Settings** tab → **Authorized domains** → **Add domain**, and enter `YOUR-GITHUB-USERNAME.github.io`.

---

## Step 5 — Create the database and lock it down

1. Go to **Build → Firestore Database → Create database**.
2. Pick a location. **`us-west1 (Oregon)`** is a good choice. You can't change it later.
3. Choose **Start in production mode** and click **Create**.
4. Open the **Rules** tab. Delete what's there, paste in the whole contents of **`firestore.rules`**, and click **Publish**.
5. Open the **Data** tab to set your invite code:
   - Click **+ Start collection**. Collection ID: `settings`. Click **Next**.
   - Document ID: `invite`.
   - Add one field: name **`code`**, type **string**, value: your secret code (for example `sunshine-2027`).
   - Click **Save**.

6. Open the **Indexes** tab and add two composite indexes on the collection `plans` (scope: Collection). They let the app skip past events until someone asks for them.
   - `audience` Ascending, `activeUntil` Descending
   - `visibleTo` Arrays, `activeUntil` Descending

---

## Step 6 — Join your own club

1. Open `https://YOUR-GITHUB-USERNAME.github.io/nice-club/`. The demo banner should be gone. (If it's still there, wait a minute and refresh.)
2. Create an account, enter your name and invite code, and post your first idea.

---

## Step 7 — Invite friends

Send them this link. It fills in the invite code for them:

```
https://YOUR-GITHUB-USERNAME.github.io/nice-club/?invite=YOUR-CODE
```

**Adding it to the home screen**
- **Android (Chrome):** open the link, tap **Install** on the app's tip card (or ⋮ menu → **Add to Home screen / Install app**).
- **iPhone (Safari):** open the link in **Safari**, tap **Share** ⬆︎ → **Add to Home Screen**.

> **iPhone tip:** if "Continue with Google" won't open inside the home-screen app, use email and password instead. It works everywhere.

---

## Step 8 — Photo albums (needs the Blaze plan and a card)

1. In Firebase, upgrade the project to **Blaze** and set a budget alert (for example $5). An alert warns you; it doesn't stop charges.
2. Go to **Build → Storage → Get started**. Choose location **`us-west1`** and **production mode**.
3. Open the **Rules** tab, paste in the whole contents of **`storage.rules`**, and click **Publish**. If Firebase asks to let Storage rules read Firestore, allow it.
4. In `app.js`, change `PHOTOS_ON = DEMO || false` to `PHOTOS_ON = true`.

Limits built in: members only, 50 photos per person in 24 hours, under 1 MB each (the app shrinks them first).

---

## Step 9 — Notifications (needs the Blaze plan)

1. In Firebase, open **Project settings → Cloud Messaging → Web Push certificates** and click **Generate key pair**. Put the long key in `firebase-config.js` as `pushKey`.
2. Open **shell.cloud.google.com** and run:

   ```
   git clone https://github.com/Pwagstaff/nice-club && bash nice-club/deploy.sh
   ```

   This sends the rules, the indexes and the notification code (`functions/`) to Firebase. To send later changes, run `cd ~/nice-club && git pull && bash deploy.sh`.

Friends turn notifications on for each phone. On iPhone, that only works from the home-screen app.

---

## Everyday tasks

| To… | Do this |
|---|---|
| Update the app | Edit or upload files on GitHub. Friends get the new version the next time they open the app (sometimes it takes two opens). |
| Remove someone | Firestore → Data → `members` → delete their document. Then change the invite code so they can't rejoin. |
| Change the invite code | Firestore → Data → `settings` → `invite` → edit `code`. People who already joined stay in. |
| Delete an idea someone posted | Firestore → Data → `plans` → delete the document. |

## Troubleshooting

- **"That invite code didn't work"**: check that the document is exactly `settings` → `invite`, with a field named `code` (lowercase) of type **string**. Also check that the rules from Step 5 were published.
- **"This sign-in method isn't turned on yet"**: repeat Step 4.
- **Google sign-in says the domain isn't authorized**: add `YOUR-GITHUB-USERNAME.github.io` under Authentication → Settings → Authorized domains.
- **Blank screen**: `firebase-config.js` probably has a typo (a missing quote or comma). Compare it against Firebase's config, character by character.

## About costs

- **Today: $0, no card.** The Spark plan allows 50,000 database reads and 20,000 writes **per day**. A group of 40 friends will use a tiny fraction of that.
- **Photo albums:** these need the pay-as-you-go **Blaze** plan. The free allowance (5 GB stored, in `us-west1`) holds roughly 12,000 shrunken photos, so the bill should normally be $0.
