// Works out the dates of repeating events. Used by both the app and the
// notification functions, so they always agree. Dates keep the same clock time
// in the club's home time zone, also when daylight saving starts or ends.

export const ZONE = "America/Los_Angeles";
export const REPEATS = { weekly: 7, biweekly: 14, monthly: 0, monthlydate: 0 };   // days between dates
export const repeats = (p) => !!p && Object.hasOwn(REPEATS, p.repeat || "");

const DAY = 24 * 3600 * 1000;
const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric"
});
function wallClock(ms) {
  const p = Object.fromEntries(parts.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return { y: p.year, m: p.month - 1, d: p.day, h: p.hour, min: p.minute };
}
// The moment when clocks in ZONE show this date and time.
function fromWallClock(y, m, d, h, min) {
  const want = Date.UTC(y, m, d, h, min);
  let ms = want;
  for (let i = 0; i < 2; i++) {
    const w = wallClock(ms);
    ms += want - Date.UTC(w.y, w.m, w.d, w.h, w.min);
  }
  return ms;
}
const firstDate = (p) => p.firstAt ?? p.startAt;
const weekday = (w) => new Date(Date.UTC(w.y, w.m, w.d)).getUTCDay();
const lengthMs = (p) => (p.durationMins || 120) * 60000;

const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

// The nth date (0 = first). "monthly" is the same weekday, like the 2nd Friday,
// and a 5th one becomes the last of the month. "monthlydate" is the same date,
// like the 15th, or the last day in months that are too short.
function nthDate(p, n) {
  const w = wallClock(firstDate(p));
  if (p.repeat === "monthlydate") return fromWallClock(w.y, w.m + n, Math.min(w.d, daysIn(w.y, w.m + n)), w.h, w.min);
  if (p.repeat !== "monthly") return fromWallClock(w.y, w.m, w.d + n * REPEATS[p.repeat], w.h, w.min);
  const week = Math.ceil(w.d / 7);
  const firstDow = new Date(Date.UTC(w.y, w.m + n, 1)).getUTCDay();
  let d = 1 + (weekday(w) - firstDow + 7) % 7 + (week - 1) * 7;
  if (d > daysIn(w.y, w.m + n)) d -= 7;
  return fromWallClock(w.y, w.m + n, d, w.h, w.min);
}

// Dates that aren't over yet at "from", including ones the poster cancelled.
export function upcoming(p, from, count) {
  const out = [];
  const step = (REPEATS[p.repeat] || 31) * DAY;
  let n = Math.max(0, Math.floor((from - firstDate(p)) / step) - 1);
  while (out.length < count) {
    const at = nthDate(p, n++);
    if (p.until && at > p.until) break;
    if (at + lengthMs(p) >= from) out.push(at);
  }
  return out;
}
export const isCancelled = (p, at) => (p.skipDates || []).includes(at);
export function nextDate(p, from) {
  return upcoming(p, from, 60).find((at) => !isCancelled(p, at)) ?? null;
}
// For a series that has ended: its last date.
export function lastDate(p) {
  let last = firstDate(p);
  for (let n = 1; n < 2000; n++) {
    const at = nthDate(p, n);
    if (at > (p.until || 0)) break;
    if (!isCancelled(p, at)) last = at;
  }
  return last;
}

const ordinal = (n) => n + (n > 3 && n < 21 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function repeatLabel(p) {
  if (!repeats(p)) return "";
  if (!firstDate(p)) return { weekly: "Every week", biweekly: "Every other week", monthly: "Every month", monthlydate: "Every month, on the same date" }[p.repeat];
  const w = wallClock(firstDate(p)), day = DAYS[weekday(w)];
  if (p.repeat === "weekly") return `Every ${day}`;
  if (p.repeat === "biweekly") return `Every other ${day}`;
  if (p.repeat === "monthlydate") return w.d === 31 ? "The last day of every month" : `The ${ordinal(w.d)} of every month`;
  return `${["First", "Second", "Third", "Fourth", "Last"][Math.ceil(w.d / 7) - 1]} ${day} of the month`;
}
// The same thing for calendar apps.
export function repeatRule(p) {
  const w = wallClock(firstDate(p)), day = DAYS[weekday(w)].slice(0, 2).toUpperCase();
  const week = Math.ceil(w.d / 7);
  // 29th to 31st: "the last of these days that exists", to match nthDate above.
  const byDate = w.d <= 28 ? w.d : `${[28, 29, 30, 31].filter((d) => d <= w.d).join(",")};BYSETPOS=-1`;
  return { monthlydate: `FREQ=MONTHLY;BYMONTHDAY=${byDate}`, weekly: "FREQ=WEEKLY", biweekly: "FREQ=WEEKLY;INTERVAL=2", monthly: `FREQ=MONTHLY;BYDAY=${week === 5 ? -1 : week}${day}` }[p.repeat];
}
// "20270108T190000" on ZONE's clock, for calendar files.
export function wallStamp(ms) {
  const w = wallClock(ms), two = (n) => String(n).padStart(2, "0");
  return `${w.y}${two(w.m + 1)}${two(w.d)}T${two(w.h)}${two(w.min)}00`;
}
