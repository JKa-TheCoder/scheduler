const test = require("node:test");
const assert = require("node:assert/strict");
const Store = require("../js/store.js");

test("DateUtils formats, adds, and clamps times cleanly", () => {
  const d = Store.DateUtils.fromISODate("2026-11-27");
  assert.equal(Store.DateUtils.toISODate(d), "2026-11-27");
  assert.equal(Store.DateUtils.toISODate(Store.DateUtils.addDays(d, 4)), "2026-12-01");
  assert.equal(Store.DateUtils.timeToMinutes("09:30"), 570);
  assert.equal(Store.DateUtils.minutesToTime(570), "09:30");
  assert.equal(Store.DateUtils.minutesToTime(120), "06:00"); // clamped to START_HOUR
  assert.equal(Store.DateUtils.formatDisplayTime("14:30"), "2:30 PM");
});

test("validateEventInput rejects invalid times and normalizes valid events", () => {
  const badTime = Store.validateEventInput({
    title: "Sync",
    date: "2026-11-27",
    start: "11:00",
    end: "10:00",
  });
  assert.equal(badTime.ok, false);

  const good = Store.validateEventInput({
    title: "  Design Review  ",
    date: "2026-11-27",
    start: "10:00",
    end: "11:30",
    category: "meetings",
    location: "  Room A ",
    completed: true,
  });
  assert.equal(good.ok, true);
  assert.equal(good.event.title, "Design Review");
  assert.equal(good.event.category, "meetings");
  assert.equal(good.event.location, "Room A");
  assert.equal(good.event.completed, true);
  assert.ok(good.event.id);
});

test("computeEventLayout splits overlapping events into side-by-side columns", () => {
  const layout = Store.computeEventLayout([
    { id: "1", start: "09:00", end: "10:30" },
    { id: "2", start: "09:30", end: "11:00" },
    { id: "3", start: "12:00", end: "13:00" },
  ]);

  const byId = Object.fromEntries(layout.map((item) => [item.id, item]));
  assert.equal(byId["1"].widthPct, 50);
  assert.equal(byId["2"].widthPct, 50);
  assert.notEqual(byId["1"].leftPct, byId["2"].leftPct);
  assert.equal(byId["3"].widthPct, 100);
  assert.equal(byId["3"].leftPct, 0);
});

test("buildICSContent escapes special characters and outputs valid VCALENDAR blocks", () => {
  const ics = Store.buildICSContent([
    {
      id: "ev-1",
      title: "Team Sync, Q4; Planning",
      date: "2026-11-27",
      start: "09:00",
      end: "10:00",
      location: "Room A, Floor 2",
      notes: "Line 1\nLine 2",
    },
  ]);

  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /SUMMARY:Team Sync\\, Q4\\; Planning/);
  assert.match(ics, /DESCRIPTION:Line 1\\nLine 2/);
  assert.match(ics, /LOCATION:Room A\\, Floor 2/);
  assert.match(ics, /END:VCALENDAR$/);
});

test("parseBackupJSON and CloudOrganizerStore support seed, update, and reset", () => {
  const organizer = new Store.CloudOrganizerStore();
  const initial = organizer.get();
  assert.ok(initial.events.length > 0);
  assert.ok(initial.tasks.length > 0);
  assert.ok(initial.routines.length > 0);

  organizer.update({ viewMode: "organizer" });
  assert.equal(organizer.get().viewMode, "organizer");

  const restored = Store.parseBackupJSON(
    JSON.stringify({ theme: "dark", events: [], tasks: [] })
  );
  assert.equal(restored.theme, "dark");
  assert.deepEqual(restored.events, []);

  assert.throws(() => Store.parseBackupJSON("[]"));

  organizer.reset();
  assert.deepEqual(organizer.get().events, []);
  assert.deepEqual(organizer.get().tasks, []);
  assert.deepEqual(organizer.get().routines, []);
});

test("normalizeSupabaseUrl strips API subpaths and validateSupabaseConfig rejects secret keys", () => {
  assert.equal(
    Store.normalizeSupabaseUrl("https://abc123.supabase.co/rest/v1/"),
    "https://abc123.supabase.co"
  );
  assert.equal(
    Store.normalizeSupabaseUrl("abc123.supabase.co/auth/v1"),
    "https://abc123.supabase.co"
  );
  assert.equal(
    Store.normalizeSupabaseUrl("https://supabase.com/dashboard/project/abc123/settings/api"),
    "https://abc123.supabase.co"
  );

  const secretCheck = Store.validateSupabaseConfig(
    "https://abc123.supabase.co/rest/v1",
    "sb_secret_not_allowed"
  );
  assert.equal(secretCheck.ok, false);

  const validCheck = Store.validateSupabaseConfig(
    "https://abc123.supabase.co/rest/v1",
    "sb_publishable_valid_key"
  );
  assert.equal(validCheck.ok, true);
  assert.equal(validCheck.config.url, "https://abc123.supabase.co");
});
