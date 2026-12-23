// ─────────────────────────────────────────────────────────────
//  This Is Nice Social Club — Firebase settings
//
//  While apiKey still says "PASTE_...", the app runs in DEMO MODE:
//  everything works, but data only lives on the device you're using.
//
//  To go live, replace this whole object with the one Firebase gives
//  you (Project settings → Your apps → Web app → "SDK setup and
//  configuration" → Config). See SETUP.md, step 3.
//
//  It's fine for these values to be public on GitHub — Firebase
//  protects your data with the security rules in firestore.rules,
//  not by hiding this config.
// ─────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: "AIzaSyA503AiUoFhuXvdp6njL8dWDKhRZY2z0QY",
  authDomain: "nice-club-94204.firebaseapp.com",
  projectId: "nice-club-94204",
  storageBucket: "nice-club-94204.firebasestorage.app",
  messagingSenderId: "103564481928",
  appId: "1:103564481928:web:1f869bfa14f6c1d482d63d"
};

// Lets phones sign up for notifications. From Firebase: Project settings →
// Cloud Messaging → Web Push certificates → Key pair. Safe to be public.
// While it's empty, everything about notifications stays hidden.
export const pushKey = "BA8pMEBOxkSc23LpybYUzUVMzy0WnEjkwoD2Lsg9TB6oMypfw9qYuwpG3XcjqX0G-kNCky1G4N2jvtSJKqqAakE";
