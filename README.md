# This Is Nice Social Club — prototype

A small app for a friend group: post an idea → friends tap **I'm in** → pick a time → event → shared photo album.

**What works now (prototype v5)**
- **Three looks:** Shoebox, Trailhead and Rec League. Everyone picks their own with the palette button; it's saved on that phone
- Sign in, then join with a personal invite, or ask to join and wait for the owner to say yes
- **People page** (owner only, under your profile picture): approve or turn down requests, text personal invites that work once, remove people or let them back in, and look at reports
- **Ideas for the app:** anyone can send the owner a feature request from their profile page
- **Report** a comment, photo, Wall post, idea or event. Only the owner sees it, with a copy of what was reported, and can remove it or keep it
- Post ideas with a rough "when" or a certain date (time optional), and how many people it takes
- **Choose who sees it:** everyone in the club, or specific people. People who aren't picked never see the idea. "Everyone" means everyone who's in the club when it's posted: people who join later don't see it unless the poster taps "Add new members". Same for the Wall
- **Private saved groups** ("Hiking crew") to pick people quickly. Only you can see your groups.
- **Pick a time:** whoever posted the idea adds one time to schedule it, or several to run a quick poll. Friends tick the times that work, and the poster picks one. **Vote on dates** in Post starts with the poll right away
- **Post an event** directly when the plan is already set, with the same choice of who sees it
- **Edit an idea** you posted: name, how many people it takes, details, time, place, repeat, picture, and who's invited. Anyone who already said they're in gets a notification saying what changed
- **Edit an event** you posted: title, time, place, details, and who's invited. Anyone you un-invite is taken off the "going" list and stops seeing it.
- **Co-hosts:** whoever posts an idea or event can choose up to 10 co-hosts, in Post or later. Co-hosts can edit it, pick the time, change who's invited, cancel single dates and bring an old idea back. They hear about changes and comments. Only the poster can delete it, end a series or choose co-hosts, and a co-host can stop any time
- **Add someone who came:** once an event has started, or any time after it's over, the poster or a co-host can add members who weren't invited, from the event or its album. They can then see it and use its photo album
- **Pictures** (optional): each post gets a drawing guessed from its name, or the poster chooses one or adds a photo
- **Two-week calendar** on the Events tab. Tap a day to open what's on it
- **Events tab:** polls and upcoming events, in date order, filtered by All (going or not answered), I'm going, or Not going. Saying "Not going" never removes access. Past events load only when someone taps "See past events", which keeps database use low.
- **Photo albums** for events that have started (once Firebase Storage is set up): photos are shrunk on the phone first, and each person can add 50 in 24 hours. An album has one "This is nice" like and one conversation, not one per photo
- **Repeating** ideas and events: every week, every 2 weeks or every month (same weekday, like the second Friday, or same date, like the 15th). One post and one answer cover the series, people can skip single dates, and the poster can cancel one date or end the series
- **Older ideas:** ideas leave the main list when their week, weekend, month or date is over ("Sometime" lasts 60 days). They move to "See older ideas", where the poster can bring them back
- **Comments** on ideas and events, with replies, for everyone who can see them
- **Wall:** posts and replies for the whole club, on their own tab
- **Notifications** (once set up): new invites, changes to things you're in, comments on what you posted, replies to you, an optional "Remind me" the day before, and a note to the poster when an idea's time passes
- **Add to calendar** once you're going: "Apple / Outlook" (an .ics file that opens the iPhone's Add Event screen) or "Google Calendar" (opens Google Calendar pre-filled)

To get it running, follow **SETUP.md**. Already set it up? Re-paste `firestore.rules` into Firebase (the rules changed) and upload the new files.

## Files

| File | What it does |
|---|---|
| `index.html` | The page that loads the app |
| `styles.css` | Colors, fonts, layout, with a section per look |
| `app.js` | Screens and what happens when you tap things |
| `looks.js` | The drawings, icons and card layouts for the three looks |
| `firebase-config.js` | **You edit this once** with your Firebase keys. While it's blank, the app runs in demo mode. |
| `backend-firebase.js` | Talks to Firebase (sign-in and database) |
| `backend-demo.js` | Pretend backend for demo mode, with sample friends, a poll, and events |
| `firestore.rules` | Security rules: who can read and change what. Paste into the Firebase console. |
| `functions/` | Runs on Firebase and sends the notifications. `notify.js` decides who hears what. `repeat.js` works out repeating dates and is also used by the app. |
| `deploy.sh`, `firebase.json`, `.firebaserc`, `firestore.indexes.json` | Send the rules, indexes and functions to Firebase in one step |
| `prepare.mjs` | Run by `deploy.sh`: asks once who runs the club, and once lists today's members on earlier "Everyone" posts |
| `storage.rules` | Security rules for photo files. Paste into the Firebase console under Storage. |
| `manifest.webmanifest`, `sw.js`, `icons/` | Let people install it on their home screen and open it offline |

## Data structure (Firestore)

```
settings/admin                   { uids }                        ← who runs the club; set by deploy.sh or in the Firebase console
members/{uid}                    { name, joinedAt, invite }      ← invite: the personal code they used, if any
requests/{uid}                   { name, email, verified, at }   ← asking to join; the owner sees these
invites/{code}                   { name, by, at, expires, usedBy, usedAt }  ← each works once, for 30 days
suggestions/{id}                 { by, at, text }                ← ideas for the app; only the owner reads them
settings/setup                   { grandfathered }               ← prepare.mjs already listed members on earlier posts
removed/{uid}                    { name, at }                    ← can't join or ask again until the owner lets them
reports/{uid}_{item}             { kind, post, item, by, text or thumb, from, at, decision }  ← decision "remove": functions/ takes it down
members/{uid}/groups/{groupId}   { name, memberIds[] }           ← private to that member
plans/{planId}                   { title, details, when, minPeople,
                                   audience: "everyone" | "people",
                                   visibleTo: [uids]  (everyone who can see it; for "everyone", the members at the time),
                                   status: "idea" | "polling" | "scheduled",
                                   createdBy, createdAt, interested: [uids], declined: [uids],
                                   hosts: [uids] (co-hosts, not the poster), editedBy: uid (who made the last change, once there are co-hosts),
                                   options: [{ id, startAt }], votes: { uid: [optionIds] },
                                   startAt, durationMins, location,
                                   pic: a drawing's name (looks.js) or a small JPEG data URL,
                                   nice: [uids] (likes on the album),
                                   repeat: "weekly" | "biweekly" | "monthly" | "monthlydate" (startAt is the first date),
                                   skipDates: [ms] (cancelled dates), skips: { uid: [ms] }, until (series ended),
                                   activeUntil }  ← end time, or 9000000000000000 while no time is set
members/{uid}/devices/{token}    { at }                           ← phones that get notifications; private
members/{uid}/reminders/{planId} { at }                           ← "Remind me" taps; private
plans/{planId}/photos/{photoId}  { by, at, thumb }                ← small preview; the file is in Storage at photos/{planId}/{photoId}
plans/{planId}/comments/{id}     { by, at, text, to, thread }     ← to: the comment being answered; thread: the first comment in that conversation
plans/{planId}/album/{id}        same as comments, but under the event's photo album
wall/{postId}                    { by, at, text, audience, visibleTo }  ← audience is "everyone" for now; the rules also allow "friends" and "people"
wall/{postId}/comments/{id}      same as comments on plans; whoever can see the post can see and add replies
                                 (functions/ keep the counts: "comments" on plans and wall posts, "albumComments"
                                 on plans, plus the last two replies in "latest" and "albumLatest")
uploads/{uid}                    { start, count, lastId, lastAt } ← daily photo limit
```

An idea's `when` is a rough phrase ("This month") or a picked date ("2027-01-16" or "2027-01-16T19:00").

Known prototype limits:
- An idea for "Choose people" keeps the list it was posted with. Adding someone to a saved group later doesn't add them to ideas you already posted.
- Editing covers ideas and scheduled events, not polls yet.
- Calendar entries are copies. If an event's time changes later, people need to re-add it.

## Later ideas (not built)
- **Friends-only wall posts:** post with audience "friends" and the friends' ids in `visibleTo`. The rules and lists already handle it; it needs a friends list and a choice on the post form.
- **Take a photo down:** let people who were at an event ask for a photo to be removed
- **Stars:** privately star people, and invite friends, starred people or both
- **Friends and connections:** replace "one club" with people connecting to each other, so friends-of-friends can be included and everyone sees the invites from the circles around them.
- Store apps (wrap with Capacitor)
