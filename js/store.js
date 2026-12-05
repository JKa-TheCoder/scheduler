(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.SchedulerStore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const DEFAULT_SUPABASE_CONFIG = {
    url: "",
    anonKey: "",
  };

  const STORAGE_KEY = "jka_schedule_reminder_v2";
  const CLOUD_CFG_KEY = "jka_schedule_supabase_cfg_v1";
  const START_HOUR = 6;
  const END_HOUR = 24;
  const HOUR_HEIGHT = 60;
  const COMPACT_BREAKPOINT = 960;

  const CATEGORIES = [
    { id: "work", label: "Deep Work", color: "#2563eb" },
    { id: "meetings", label: "Meetings & Calls", color: "#7c3aed" },
    { id: "personal", label: "Personal & Errands", color: "#059669" },
    { id: "health", label: "Health & Fitness", color: "#d97706" },
    { id: "learning", label: "Learning & Reading", color: "#0891b2" },
  ];

  const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

  const DateUtils = {
    toISODate(date) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, "0");
      const d = String(date.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    },
    fromISODate(isoStr) {
      const [y, m, d] = String(isoStr).split("-").map(Number);
      return new Date(y, m - 1, d);
    },
    addDays(date, days) {
      const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      copy.setDate(copy.getDate() + days);
      return copy;
    },
    startOfWeek(date) {
      const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      copy.setDate(copy.getDate() - copy.getDay());
      return copy;
    },
    timeToMinutes(hhmm) {
      const [h, m] = String(hhmm).split(":").map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) return 0;
      return h * 60 + m;
    },
    minutesToTime(totalMins) {
      const clamped = Math.max(START_HOUR * 60, Math.min(END_HOUR * 60 - 15, totalMins));
      const h = Math.floor(clamped / 60);
      const m = clamped % 60;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    },
    formatDisplayTime(hhmm) {
      const [h, m] = String(hhmm).split(":").map(Number);
      const suffix = h >= 12 ? "PM" : "AM";
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
    },
  };

  function buildSeedData(anchorDate = new Date()) {
    const todayISO = DateUtils.toISODate(anchorDate);
    const tomorrowISO = DateUtils.toISODate(DateUtils.addDays(anchorDate, 1));
    const yesterdayISO = DateUtils.toISODate(DateUtils.addDays(anchorDate, -1));
    const plus2ISO = DateUtils.toISODate(DateUtils.addDays(anchorDate, 2));

    return {
      theme: "light",
      viewMode: "week",
      selectedDate: todayISO,
      miniCalMonth: todayISO.slice(0, 7),
      visibleCategories: [...CATEGORY_IDS],
      taskFilter: "all",
      scratchpads: {
        [todayISO]:
          "Top 3 Priorities Today:\n1. Finish core architecture milestone\n2. Clear inbox before 4:00 PM\n3. Evening workout & reading",
      },
      events: [
        {
          id: "ev-1",
          title: "Morning Deep Work Block",
          date: todayISO,
          start: "08:30",
          end: "10:30",
          category: "work",
          location: "Home Desk",
          notes: "Zero notifications. Focus on primary deliverable.",
          completed: false,
        },
        {
          id: "ev-2",
          title: "Project Sync & Planning",
          date: todayISO,
          start: "11:00",
          end: "12:00",
          category: "meetings",
          location: "Video Call",
          notes: "Review weekly milestones and unblock dependencies.",
          completed: false,
        },
        {
          id: "ev-3",
          title: "Lunch & Walk Outdoors",
          date: todayISO,
          start: "12:30",
          end: "13:30",
          category: "health",
          location: "Neighborhood Park",
          notes: "Step away from screens and recharge.",
          completed: false,
        },
        {
          id: "ev-4",
          title: "System Design & Documentation",
          date: todayISO,
          start: "14:30",
          end: "16:30",
          category: "work",
          location: "Studio",
          notes: "Document API contracts and data schemas.",
          completed: false,
        },
        {
          id: "ev-5",
          title: "Strength & Conditioning",
          date: todayISO,
          start: "17:30",
          end: "18:30",
          category: "health",
          location: "Gym",
          notes: "Upper body + 15 min mobility.",
          completed: false,
        },
        {
          id: "ev-6",
          title: "Weekly Review & Inbox Zero",
          date: tomorrowISO,
          start: "09:00",
          end: "10:30",
          category: "personal",
          location: "Desk",
          notes: "Organize upcoming tasks and clear backlog.",
          completed: false,
        },
        {
          id: "ev-7",
          title: "Technical Reading & Research",
          date: tomorrowISO,
          start: "15:00",
          end: "16:30",
          category: "learning",
          location: "Reading Chair",
          notes: "Notes on distributed systems patterns.",
          completed: false,
        },
        {
          id: "ev-8",
          title: "Sprint Retrospective",
          date: yesterdayISO,
          start: "10:00",
          end: "11:00",
          category: "meetings",
          location: "Conference Room",
          notes: "Captured key takeaways.",
          completed: true,
        },
        {
          id: "ev-9",
          title: "Feature Prototype Build",
          date: plus2ISO,
          start: "09:30",
          end: "12:00",
          category: "work",
          location: "Home Office",
          notes: "Build interactive prototype.",
          completed: false,
        },
      ],
      tasks: [
        {
          id: "tsk-1",
          title: "Finalize Q4 personal project roadmap",
          category: "work",
          priority: "high",
          duration: 60,
          scheduledEventId: null,
          completed: false,
          subtasks: [
            { id: "st-1", text: "Define core MVP features", done: true },
            { id: "st-2", text: "Estimate weekly milestones", done: false },
          ],
        },
        {
          id: "tsk-2",
          title: "Prepare slides for Monday demo",
          category: "meetings",
          priority: "high",
          duration: 90,
          scheduledEventId: null,
          completed: false,
          subtasks: [
            { id: "st-3", text: "Record 2-minute walkthrough clip", done: false },
            { id: "st-4", text: "Verify live data metrics", done: false },
          ],
        },
        {
          id: "tsk-3",
          title: "Organize tax & expense receipts",
          category: "personal",
          priority: "medium",
          duration: 45,
          scheduledEventId: null,
          completed: false,
          subtasks: [],
        },
        {
          id: "tsk-4",
          title: "Read Chapter 4 of Designing Data-Intensive Apps",
          category: "learning",
          priority: "low",
          duration: 60,
          scheduledEventId: null,
          completed: false,
          subtasks: [],
        },
      ],
      routines: [
        {
          id: "rtn-1",
          title: "Morning Deep Work Block",
          start: "08:30",
          end: "10:30",
          category: "work",
          notes: "High-leverage creative/engineering focus.",
        },
        {
          id: "rtn-2",
          title: "Midday Reset & Walk",
          start: "12:30",
          end: "13:15",
          category: "health",
          notes: "Sunlight and movement break.",
        },
        {
          id: "rtn-3",
          title: "Evening Shutdown & Plan Tomorrow",
          start: "18:00",
          end: "18:30",
          category: "personal",
          notes: "Review completed tasks and pick top 3 for tomorrow.",
        },
      ],
    };
  }

  function validateEventInput(input) {
    const title = String(input.title || "").trim();
    const date = String(input.date || "").trim();
    const start = String(input.start || "").trim();
    const end = String(input.end || "").trim();
    const category = CATEGORY_IDS.includes(input.category) ? input.category : "work";

    if (!title) return { ok: false, error: "Please enter an event title." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, error: "Please choose a valid date." };
    }
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
      return { ok: false, error: "Please enter valid start and end times." };
    }
    if (DateUtils.timeToMinutes(end) <= DateUtils.timeToMinutes(start)) {
      return { ok: false, error: "End time must be after start time." };
    }

    return {
      ok: true,
      event: {
        id: input.id || `ev-${Date.now()}`,
        title,
        date,
        start,
        end,
        category,
        location: String(input.location || "").trim(),
        notes: String(input.notes || "").trim(),
        completed: Boolean(input.completed),
      },
    };
  }

  function computeEventLayout(dayEvents) {
    if (!dayEvents.length) return [];

    const sorted = [...dayEvents]
      .map((ev) => ({
        ...ev,
        startMin: DateUtils.timeToMinutes(ev.start),
        endMin: Math.max(DateUtils.timeToMinutes(ev.end), DateUtils.timeToMinutes(ev.start) + 15),
      }))
      .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

    const clusters = [];
    let currentCluster = [];
    let clusterEnd = -1;

    sorted.forEach((ev) => {
      if (currentCluster.length === 0 || ev.startMin < clusterEnd) {
        currentCluster.push(ev);
        clusterEnd = Math.max(clusterEnd, ev.endMin);
      } else {
        clusters.push(currentCluster);
        currentCluster = [ev];
        clusterEnd = ev.endMin;
      }
    });
    if (currentCluster.length > 0) clusters.push(currentCluster);

    const positioned = [];
    clusters.forEach((cluster) => {
      const columns = [];
      cluster.forEach((ev) => {
        let placedCol = -1;
        for (let c = 0; c < columns.length; c++) {
          const lastInCol = columns[c][columns[c].length - 1];
          if (lastInCol.endMin <= ev.startMin) {
            placedCol = c;
            break;
          }
        }
        if (placedCol === -1) {
          placedCol = columns.length;
          columns.push([]);
        }
        columns[placedCol].push(ev);
        ev._col = placedCol;
      });

      const totalCols = columns.length;
      cluster.forEach((ev) => {
        const col = ev._col;
        delete ev._col;
        positioned.push({
          ...ev,
          widthPct: 100 / totalCols,
          leftPct: (col / totalCols) * 100,
        });
      });
    });

    return positioned;
  }

  function escapeICSText(value) {
    return String(value || "")
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  function buildICSContent(events) {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//JKa’s Schedule & Reminder//Personal Schedule Organizer//EN",
      "CALSCALE:GREGORIAN",
    ];

    events.forEach((ev) => {
      const dateCompact = String(ev.date || "").replace(/-/g, "");
      const startCompact = `${String(ev.start || "00:00").replace(":", "")}00`;
      const endCompact = `${String(ev.end || "00:00").replace(":", "")}00`;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${ev.id}@jka-schedule-reminder.local`,
        `DTSTAMP:${dateCompact}T${startCompact}`,
        `DTSTART:${dateCompact}T${startCompact}`,
        `DTEND:${dateCompact}T${endCompact}`,
        `SUMMARY:${escapeICSText(ev.title)}`,
        `DESCRIPTION:${escapeICSText(ev.notes)}`,
        `LOCATION:${escapeICSText(ev.location)}`,
        "END:VEVENT"
      );
    });

    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  }

  function parseBackupJSON(jsonText) {
    const parsed = JSON.parse(String(jsonText));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid JSON backup file");
    }
    return { ...buildSeedData(), ...parsed };
  }

  function getStorage() {
    try {
      return typeof root.localStorage !== "undefined" ? root.localStorage : null;
    } catch {
      return null;
    }
  }

  function normalizeSupabaseUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return "";

    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

    let parsed;
    try {
      parsed = new URL(withProtocol);
    } catch {
      return "";
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }

    // Handle accidentally pasted Supabase dashboard URLs
    const dashMatch =
      (parsed.hostname === "supabase.com" || parsed.hostname === "app.supabase.com") &&
      parsed.pathname.match(/^\/dashboard\/project\/([a-z0-9-]+)/i);
    if (dashMatch) {
      return `https://${dashMatch[1]}.supabase.co`;
    }

    // Hosted Supabase projects must use bare origin (strips /rest/v1, /auth/v1, etc.)
    if (/\.supabase\.(co|in|red)$/i.test(parsed.hostname)) {
      return parsed.origin;
    }

    // Self-hosted / local Supabase: strip known API subpaths & trailing slashes
    const cleanPath = parsed.pathname
      .replace(/\/(rest|auth|storage|realtime|functions)\/v1(\/.*)?$/i, "")
      .replace(/\/+$/, "");

    return `${parsed.origin}${cleanPath}`;
  }

  function validateSupabaseConfig(rawUrl, rawKey) {
    const url = normalizeSupabaseUrl(rawUrl);
    const anonKey = String(rawKey || "").trim();

    if (!url) {
      return {
        ok: false,
        error: "Enter a valid Supabase Project URL (https://<project-ref>.supabase.co).",
      };
    }

    try {
      const { hostname } = new URL(url);
      if (hostname !== "localhost" && !hostname.includes(".")) {
        return {
          ok: false,
          error: "Enter a full Project URL like https://<project-ref>.supabase.co.",
        };
      }
    } catch {
      return { ok: false, error: "Invalid Supabase Project URL." };
    }

    if (!anonKey) {
      return {
        ok: false,
        error: "Enter your Supabase Publishable key (sb_publishable_...).",
      };
    }

    if (/^sb_secret_/i.test(anonKey)) {
      return {
        ok: false,
        error:
          "Never use a Secret key (sb_secret_...) in browser code. Use the Publishable key instead.",
      };
    }

    return { ok: true, config: { url, anonKey } };
  }

  class CloudOrganizerStore {
    constructor(onStatusChange) {
      this.listeners = new Set();
      this.onStatusChange = typeof onStatusChange === "function" ? onStatusChange : () => {};
      this.state = this.loadLocal();
      this.supabase = null;
      this.user = null;
      this.syncStatus = "offline";
      this.lastSyncedAt = null;
      this.lastError = null;
      this.syncTimer = null;
      this.hasPendingPush = false;
      this.isPulling = false;
      this.authSubscription = null;
      this.initCloudClient();
    }

    loadLocal() {
      const storage = getStorage();
      if (!storage) return buildSeedData();
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return buildSeedData();
        return { ...buildSeedData(), ...JSON.parse(raw) };
      } catch {
        return buildSeedData();
      }
    }

    getSupabaseConfig() {
      const storage = getStorage();
      let saved = null;
      if (storage) {
        try {
          const raw = storage.getItem(CLOUD_CFG_KEY);
          if (raw) saved = JSON.parse(raw);
        } catch {
          saved = null;
        }
      }

      const rawUrl = (saved && saved.url) || DEFAULT_SUPABASE_CONFIG.url || "";
      const rawKey = (saved && saved.anonKey) || DEFAULT_SUPABASE_CONFIG.anonKey || "";

      return {
        url: normalizeSupabaseUrl(rawUrl),
        anonKey: String(rawKey).trim(),
      };
    }

    async saveSupabaseConfig(url, anonKey) {
      const validation = validateSupabaseConfig(url, anonKey);
      if (!validation.ok) return validation;

      const storage = getStorage();
      if (storage) {
        storage.setItem(CLOUD_CFG_KEY, JSON.stringify(validation.config));
      }

      await this.initCloudClient();
      return { ok: true, config: validation.config };
    }

    async initCloudClient() {
      if (this.authSubscription) {
        try {
          this.authSubscription.unsubscribe();
        } catch (_) {}
        this.authSubscription = null;
      }

      const cfg = this.getSupabaseConfig();
      if (!cfg.url || !cfg.anonKey || !root.supabase) {
        this.supabase = null;
        this.user = null;
        this.lastError = null;
        this.setSyncStatus("offline");
        return;
      }

      try {
        this.supabase = root.supabase.createClient(cfg.url, cfg.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        });

        const { data } = await this.supabase.auth.getSession();
        this.user = data?.session?.user || null;

        const { data: subData } = this.supabase.auth.onAuthStateChange((event, session) => {
          this.user = session?.user || null;
          if (event === "SIGNED_IN" && this.user) {
            this.pullFromCloud();
          } else if (event === "SIGNED_OUT" || !this.user) {
            this.lastError = null;
            this.hasPendingPush = false;
            this.setSyncStatus("offline");
          }
        });
        this.authSubscription = subData?.subscription || null;

        if (this.user) {
          await this.pullFromCloud();
        } else {
          this.setSyncStatus("offline");
        }
      } catch (err) {
        console.error("Supabase init failed:", err);
        this.supabase = null;
        this.lastError = err?.message || "Supabase initialization failed";
        this.setSyncStatus("error");
      }
    }

    setSyncStatus(status) {
      this.syncStatus = status;
      this.onStatusChange(this);
    }

    async pullFromCloud() {
      if (!this.supabase || !this.user) {
        return { ok: false, error: "Not signed in" };
      }
      if (this.hasPendingPush || this.syncTimer) {
        return this.pushToCloudNow();
      }
      if (this.isPulling) return { ok: true };

      this.isPulling = true;
      this.setSyncStatus("syncing");

      try {
        const { data, error } = await this.supabase
          .from("user_schedules")
          .select("payload, updated_at")
          .eq("user_id", this.user.id)
          .maybeSingle();

        if (error) throw error;

        if (data && data.payload && Object.keys(data.payload).length > 0) {
          this.state = { ...buildSeedData(), ...data.payload };
          const storage = getStorage();
          if (storage) storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
          this.lastSyncedAt = new Date();
          this.lastError = null;
          this.notify();
          this.setSyncStatus("synced");
          return { ok: true };
        }

        return await this.pushToCloudNow();
      } catch (err) {
        console.error("Cloud pull error:", err);
        this.lastError = err?.message || "Failed to pull schedule from cloud";
        this.setSyncStatus("error");
        return { ok: false, error: this.lastError };
      } finally {
        this.isPulling = false;
      }
    }

    async pushToCloudNow() {
      if (!this.supabase || !this.user) {
        return { ok: false, error: "Not signed in" };
      }

      clearTimeout(this.syncTimer);
      this.syncTimer = null;
      this.setSyncStatus("syncing");

      try {
        const { error } = await this.supabase.from("user_schedules").upsert(
          {
            user_id: this.user.id,
            payload: this.state,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );

        if (error) throw error;

        this.hasPendingPush = false;
        this.lastError = null;
        this.lastSyncedAt = new Date();
        this.setSyncStatus("synced");
        return { ok: true };
      } catch (err) {
        console.error("Cloud push error:", err);
        this.hasPendingPush = true;
        this.lastError = err?.message || "Failed to push schedule to cloud";
        this.setSyncStatus("error");
        return { ok: false, error: this.lastError };
      }
    }

    async syncNow() {
      if (this.hasPendingPush || this.syncTimer) {
        return this.pushToCloudNow();
      }
      return this.pullFromCloud();
    }

    save() {
      const storage = getStorage();
      if (storage) {
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        } catch (err) {
          console.error("Local save failed:", err);
        }
      }

      if (this.supabase && this.user) {
        this.hasPendingPush = true;
        this.setSyncStatus("syncing");
        clearTimeout(this.syncTimer);
        this.syncTimer = setTimeout(() => {
          this.syncTimer = null;
          this.pushToCloudNow();
        }, 650);
      }
    }

    get() {
      return this.state;
    }

    update(updater) {
      this.state =
        typeof updater === "function"
          ? updater(this.state)
          : { ...this.state, ...updater };
      this.save();
      this.notify();
    }

    reset() {
      this.state = {
        ...this.state,
        visibleCategories: [...CATEGORY_IDS],
        taskFilter: "all",
        scratchpads: {},
        events: [],
        tasks: [],
        routines: [],
      };
      this.save();
      this.notify();
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    notify() {
      this.listeners.forEach((fn) => fn(this.state));
    }
  }

  return {
    STORAGE_KEY,
    CLOUD_CFG_KEY,
    START_HOUR,
    END_HOUR,
    HOUR_HEIGHT,
    COMPACT_BREAKPOINT,
    CATEGORIES,
    DateUtils,
    buildSeedData,
    validateEventInput,
    computeEventLayout,
    buildICSContent,
    parseBackupJSON,
    normalizeSupabaseUrl,
    validateSupabaseConfig,
    CloudOrganizerStore,
  };
});
