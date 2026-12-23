#!/bin/bash
# Sends the security rules, database indexes, and notification code to Firebase.
# Run it in Google Cloud Shell (SETUP.md, step 9). Safe to run again any time.
cd "$(dirname "$0")" || exit 1
FB="npx -y firebase-tools@latest"

echo "== 1 of 3: getting ready (a few minutes the first time)"
(cd functions && npm ci --no-audit --no-fund --loglevel=error) || exit 1

echo "== 2 of 3: signing in to Firebase"
$FB projects:list >/dev/null 2>&1 || $FB login --no-localhost || exit 1

echo "== 3 of 3: sending everything to Firebase"
if $FB deploy --only firestore,storage,functions; then
  echo; echo "ALL DONE. Tell Claude it worked."
else
  echo; echo "Something didn't finish. The first time, Firebase often needs a few minutes"
  echo "to set up permissions: wait 5 minutes and run this again:  bash deploy.sh"
  echo "If it fails twice, copy the red text and send it to Claude."
fi
