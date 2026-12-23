#!/bin/bash
# Sends the security rules, database indexes, and notification code to Firebase.
# Run it in Google Cloud Shell (SETUP.md, step 9). Safe to run again any time.
cd "$(dirname "$0")" || exit 1
# Get the newest version first, then carry on with it.
if [ "$1" != "--updated" ]; then git pull -q --ff-only; exec bash deploy.sh --updated; fi
VERSION=$(grep -o 'nice-club-v[0-9-]*' sw.js | sed 's/nice-club-v//')
FB="npx -y firebase-tools@latest"

echo "== 1 of 3: getting ready (a few minutes the first time)"
(cd functions && npm ci --no-audit --no-fund --loglevel=error) || exit 1

echo "== 2 of 3: signing in to Firebase"
$FB projects:list >/dev/null 2>&1 || $FB login --no-localhost || exit 1

echo "== 3 of 3: sending everything to Firebase"
# Has to come first: the new rules go by who's listed on each post.
if ! node prepare.mjs posts; then
  echo; echo "Stopped before changing anything: it couldn't read the database."
  echo "If Google asks you to authorize Cloud Shell, say yes, then run the same command again."
  exit 1
fi
if $FB deploy --only firestore,storage,functions; then
  # The first time, asks who runs the club.
  if ! node prepare.mjs owner; then
    echo; echo "Almost: everything was sent, but it couldn't save who runs the club."
    echo "If Google asks you to authorize Cloud Shell, say yes, then run the same command again."
    exit 1
  fi
  echo; echo "ALL DONE (version $VERSION). Tell Claude it worked."
else
  echo; echo "Something didn't finish. The first time, Firebase often needs a few minutes"
  echo "to set up permissions: wait 5 minutes and run the same command again:  bash nice-club/deploy.sh"
  echo "If it fails twice, copy the red text and send it to Claude."
fi
