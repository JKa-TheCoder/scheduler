(function () {
  "use strict";

  const {
    START_HOUR,
    END_HOUR,
    HOUR_HEIGHT,
    COMPACT_BREAKPOINT,
    DateUtils,
    validateEventInput,
    buildICSContent,
    parseBackupJSON,
    normalizeSupabaseUrl,
    CloudOrganizerStore,
  } = window.SchedulerStore;
  const Views = window.SchedulerViews;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function toast(message) {
    const stack = $("#toastStack");
    const el = document.createElement("div");
    el.className = "toast-item";
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 180ms ease";
      setTimeout(() => el.remove(), 200);
    }, 2600);
  }

  function closeMobileSidebar() {
    $("#appShell").classList.remove("sidebar-open");
  }

  function updateCloudStatusUI(cloudStore) {
    const pill = $("#cloudSyncBtn");
    const label = $("#cloudSyncLabel");
    if (!pill || !label) return;

    pill.classList.remove("synced", "syncing", "offline", "error");
    if (cloudStore.user) {
      if (cloudStore.syncStatus === "syncing") {
        pill.classList.add("syncing");
        label.textContent = "Syncing...";
      } else if (cloudStore.syncStatus === "error") {
        pill.classList.add("error");
        label.textContent = "Sync Error";
      } else {
        pill.classList.add("synced");
        label.textContent = "Cloud Synced";
      }
    } else {
      pill.classList.add("offline");
      label.textContent = "Local Only";
    }

    const signedInPane = $("#cloudSignedInPane");
    const signedOutPane = $("#cloudSignedOutPane");
    if (signedInPane && signedOutPane) {
      if (cloudStore.user) {
        signedInPane.classList.remove("hidden");
        signedInPane.classList.add("flex");
        signedOutPane.classList.add("hidden");
        $("#signedInEmailLabel").textContent = cloudStore.user.email || "Authenticated User";
        const statusEl = $("#lastSyncTimeLabel");
        if (cloudStore.syncStatus === "error" && cloudStore.lastError) {
          statusEl.textContent = `Sync error: ${cloudStore.lastError}`;
          statusEl.style.color = "var(--prio-high)";
        } else {
          statusEl.style.color = "var(--cat-personal)";
          statusEl.textContent = cloudStore.lastSyncedAt
            ? `Last synced at ${cloudStore.lastSyncedAt.toLocaleTimeString()}`
            : "Connected to Supabase cloud";
        }
      } else {
        signedInPane.classList.add("hidden");
        signedInPane.classList.remove("flex");
        signedOutPane.classList.remove("hidden");
      }
    }
  }

  const store = new CloudOrganizerStore(updateCloudStatusUI);

  function renderApp(state) {
    document.documentElement.setAttribute("data-theme", state.theme);

    $$(".segmented-btn").forEach((btn) => {
      const isActive = btn.dataset.mode === state.viewMode;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    $("#timeGridView").classList.toggle(
      "hidden",
      state.viewMode !== "week" && state.viewMode !== "day"
    );
    $("#monthGridView").classList.toggle("hidden", state.viewMode !== "month");
    $("#organizerView").classList.toggle("hidden", state.viewMode !== "organizer");

    const searchQuery = $("#globalSearchInput")?.value || "";

    const miniCal = Views.renderMiniCalendar(state);
    $("#miniCalMonthLabel").textContent = miniCal.monthLabel;
    $("#miniCalGrid").innerHTML = miniCal.gridHtml;
    $("#categoryFilterList").innerHTML = Views.renderSidebarCategories(state);
    $("#sidebarInboxList").innerHTML = Views.renderSidebarInbox(state);

    if (state.viewMode === "week" || state.viewMode === "day") {
      const vm = Views.buildTimeGridViewModel(state, searchQuery);
      $("#daySplitWrapper").classList.toggle("day-mode-active", vm.isDayMode);
      $("#dayAgendaPanel").classList.toggle("hidden", !vm.isDayMode);
      $("#activeRangeHeading").textContent = vm.rangeHeading;

      const headerEl = $("#calDaysHeader");
      headerEl.classList.toggle("single-day", vm.isDayMode);
      headerEl.innerHTML = vm.daysHeaderHtml;

      $("#timeGutter").innerHTML = vm.gutterHtml;

      const gridEl = $("#calColumnsGrid");
      gridEl.classList.toggle("single-day", vm.isDayMode);
      gridEl.innerHTML = vm.columnsHtml;

      if (vm.daySummary) {
        $("#dayHoursBadge").textContent = vm.daySummary.hoursBadge;
        $("#daySummarySubtitle").textContent = vm.daySummary.subtitle;
        $("#dayQuickRoutinesList").innerHTML = vm.daySummary.quickRoutinesHtml;

        const padEl = $("#dailyScratchpadInput");
        if (document.activeElement !== padEl) {
          padEl.value = vm.daySummary.scratchpadText;
        }
      }
    } else if (state.viewMode === "month") {
      const vm = Views.buildMonthGridViewModel(state, searchQuery);
      $("#activeRangeHeading").textContent = vm.rangeHeading;
      $("#monthCellsGrid").innerHTML = vm.cellsHtml;
    } else if (state.viewMode === "organizer") {
      const vm = Views.buildOrganizerViewModel(state, searchQuery);
      $("#activeRangeHeading").textContent = vm.rangeHeading;
      $("#countFilterAll").textContent = String(vm.counts.all);
      $("#countFilterUnscheduled").textContent = String(vm.counts.unscheduled);
      $("#countFilterScheduled").textContent = String(vm.counts.scheduled);
      $("#countFilterHigh").textContent = String(vm.counts.high);
      $("#countFilterCompleted").textContent = String(vm.counts.completed);

      $$(".org-filter-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.taskFilter === state.taskFilter);
      });

      $("#orgListHeading").textContent = vm.listHeading;
      $("#organizerTasksContainer").innerHTML = vm.tasksHtml;
      $("#routinesContainer").innerHTML = vm.routinesHtml;
    }
  }

  /* ========================================================================
     DRAG-AND-DROP TIME-BLOCKING ENGINE
     ======================================================================== */
  let activeDragPayload = null;

  function setupCalendarDragAndDrop() {
    document.addEventListener("dragstart", (e) => {
      const eventBlock = e.target.closest(".cal-event");
      if (eventBlock) {
        activeDragPayload = { type: "event", eventId: eventBlock.dataset.eventId };
        eventBlock.style.opacity = "0.5";
        e.dataTransfer.effectAllowed = "move";
        return;
      }

      const taskChip = e.target.closest(".draggable-task-chip");
      if (taskChip) {
        activeDragPayload = { type: "task", taskId: taskChip.dataset.taskId };
        e.dataTransfer.effectAllowed = "copyMove";
      }
    });

    document.addEventListener("dragend", () => {
      $$(".cal-event").forEach((el) => (el.style.opacity = "1"));
      $$(".day-column").forEach((col) => col.classList.remove("drop-target-active"));
      activeDragPayload = null;
    });

    const gridEl = $("#calColumnsGrid");

    gridEl.addEventListener("dragover", (e) => {
      if (!activeDragPayload) return;
      e.preventDefault();
      const col = e.target.closest(".day-column");
      $$(".day-column").forEach((c) => c.classList.toggle("drop-target-active", c === col));
    });

    gridEl.addEventListener("drop", (e) => {
      e.preventDefault();
      const col = e.target.closest(".day-column");
      $$(".day-column").forEach((c) => c.classList.remove("drop-target-active"));
      if (!col || !activeDragPayload) return;

      const targetDate = col.dataset.columnDate;
      const colRect = col.getBoundingClientRect();
      const offsetY = Math.max(0, e.clientY - colRect.top);
      const rawMinutesFromStart = (offsetY / HOUR_HEIGHT) * 60;
      const snappedStartMins = START_HOUR * 60 + Math.round(rawMinutesFromStart / 15) * 15;

      if (activeDragPayload.type === "event") {
        const ev = store.get().events.find((item) => item.id === activeDragPayload.eventId);
        if (!ev) return;

        const duration = Math.max(
          15,
          DateUtils.timeToMinutes(ev.end) - DateUtils.timeToMinutes(ev.start)
        );
        const newStart = DateUtils.minutesToTime(snappedStartMins);
        const newEnd = DateUtils.minutesToTime(
          Math.min(END_HOUR * 60, snappedStartMins + duration)
        );

        store.update((prev) => ({
          ...prev,
          events: prev.events.map((item) =>
            item.id === ev.id ? { ...item, date: targetDate, start: newStart, end: newEnd } : item
          ),
        }));
        toast(`Rescheduled "${ev.title}" to ${DateUtils.formatDisplayTime(newStart)}`);
      } else if (activeDragPayload.type === "task") {
        const task = store.get().tasks.find((t) => t.id === activeDragPayload.taskId);
        if (!task) return;

        const duration = task.duration || 60;
        const newStart = DateUtils.minutesToTime(snappedStartMins);
        const newEnd = DateUtils.minutesToTime(
          Math.min(END_HOUR * 60, snappedStartMins + duration)
        );
        const newEventId = `ev-${Date.now()}`;

        store.update((prev) => ({
          ...prev,
          events: [
            ...prev.events,
            {
              id: newEventId,
              title: task.title,
              date: targetDate,
              start: newStart,
              end: newEnd,
              category: task.category,
              location: "",
              notes: "Scheduled from Task Inbox",
              completed: false,
            },
          ],
          tasks: prev.tasks.map((t) =>
            t.id === task.id ? { ...t, scheduledEventId: newEventId } : t
          ),
        }));
        toast(`Time-blocked "${task.title}" on ${targetDate}`);
      }
    });
  }

  /* ========================================================================
     MODALS & ICS EXPORTER
     ======================================================================== */
  function openCloudModal() {
    const cfg = store.getSupabaseConfig();
    $("#sbUrlInput").value = cfg.url || "";
    $("#sbKeyInput").value = cfg.anonKey || "";
    updateCloudStatusUI(store);
    $("#cloudModal").classList.remove("hidden");
  }

  function closeCloudModal() {
    $("#cloudModal").classList.add("hidden");
  }

  function openEventModal({ event = null, defaultDate = null, defaultStart = "09:00" } = {}) {
    const modal = $("#eventModal");
    const deleteBtn = $("#deleteEventBtn");

    if (event) {
      $("#eventModalTitle").textContent = "Edit Time Block";
      $("#eventIdInput").value = event.id;
      $("#eventTitleInput").value = event.title;
      $("#eventDateInput").value = event.date;
      $("#eventCategoryInput").value = event.category;
      $("#eventStartInput").value = event.start;
      $("#eventEndInput").value = event.end;
      $("#eventLocationInput").value = event.location || "";
      $("#eventNotesInput").value = event.notes || "";
      $("#eventCompletedCheckbox").checked = Boolean(event.completed);
      $("#saveAsRoutineCheckbox").checked = false;
      deleteBtn.classList.remove("hidden");
    } else {
      $("#eventModalTitle").textContent = "Schedule Time Block";
      $("#eventIdInput").value = "";
      $("#eventTitleInput").value = "";
      $("#eventDateInput").value = defaultDate || store.get().selectedDate;
      $("#eventCategoryInput").value = "work";
      $("#eventStartInput").value = defaultStart;
      const endMins = Math.min(END_HOUR * 60 - 15, DateUtils.timeToMinutes(defaultStart) + 60);
      $("#eventEndInput").value = DateUtils.minutesToTime(endMins);
      $("#eventLocationInput").value = "";
      $("#eventNotesInput").value = "";
      $("#eventCompletedCheckbox").checked = false;
      $("#saveAsRoutineCheckbox").checked = false;
      deleteBtn.classList.add("hidden");
    }

    modal.classList.remove("hidden");
    $("#eventTitleInput").focus();
  }

  function closeEventModal() {
    $("#eventModal").classList.add("hidden");
  }

  function openTaskModal(task = null) {
    const modal = $("#taskModal");
    const deleteBtn = $("#deleteTaskBtn");

    if (task) {
      $("#taskModalTitle").textContent = "Edit Task";
      $("#taskIdInput").value = task.id;
      $("#taskTitleInput").value = task.title;
      $("#taskCategoryInput").value = task.category;
      $("#taskPriorityInput").value = task.priority;
      $("#taskDurationInput").value = String(task.duration || 60);
      $("#taskSubtasksInput").value = (task.subtasks || []).map((s) => s.text).join("\n");
      deleteBtn.classList.remove("hidden");
    } else {
      $("#taskModalTitle").textContent = "Create Task";
      $("#taskIdInput").value = "";
      $("#taskTitleInput").value = "";
      $("#taskCategoryInput").value = "work";
      $("#taskPriorityInput").value = "medium";
      $("#taskDurationInput").value = "60";
      $("#taskSubtasksInput").value = "";
      deleteBtn.classList.add("hidden");
    }

    modal.classList.remove("hidden");
    $("#taskTitleInput").focus();
  }

  function closeTaskModal() {
    $("#taskModal").classList.add("hidden");
  }

  function exportScheduleToICS() {
    const content = buildICSContent(store.get().events);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jka-schedule-reminder-${DateUtils.toISODate(new Date())}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported calendar (.ics) file");
  }

  function navigateRange(direction) {
    const state = store.get();
    const current = DateUtils.fromISODate(state.selectedDate);
    let nextDate = current;
    if (state.viewMode === "day") nextDate = DateUtils.addDays(current, direction);
    else if (state.viewMode === "month") {
      nextDate = new Date(current.getFullYear(), current.getMonth() + direction, 1);
    } else {
      nextDate = DateUtils.addDays(current, direction * 7);
    }

    const iso = DateUtils.toISODate(nextDate);
    store.update({ selectedDate: iso, miniCalMonth: iso.slice(0, 7) });
  }

  /* ========================================================================
     EVENT BINDINGS & KEYBOARD SHORTCUTS
     ======================================================================== */
  function bindAppEvents() {
    $("#toggleSidebarBtn").addEventListener("click", () => {
      const shell = $("#appShell");
      if (window.innerWidth <= COMPACT_BREAKPOINT) {
        shell.classList.toggle("sidebar-open");
      } else {
        shell.classList.toggle("sidebar-hidden");
      }
    });

    $("#closeSidebarBtn").addEventListener("click", closeMobileSidebar);
    $("#sidebarBackdrop").addEventListener("click", closeMobileSidebar);

    window.addEventListener("resize", () => {
      if (window.innerWidth > COMPACT_BREAKPOINT) {
        closeMobileSidebar();
      }
    });

    $("#themeToggleBtn").addEventListener("click", () => {
      const next = store.get().theme === "light" ? "dark" : "light";
      store.update({ theme: next });
      toast(`Switched to ${next} mode`);
    });

    $$(".segmented-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.update({ viewMode: btn.dataset.mode });
      });
    });

    $("#todayBtn").addEventListener("click", () => {
      const todayISO = DateUtils.toISODate(new Date());
      store.update({ selectedDate: todayISO, miniCalMonth: todayISO.slice(0, 7) });
    });

    $("#prevRangeBtn").addEventListener("click", () => navigateRange(-1));
    $("#nextRangeBtn").addEventListener("click", () => navigateRange(1));

    $("#miniCalPrevBtn").addEventListener("click", () => {
      const [y, m] = store.get().miniCalMonth.split("-").map(Number);
      const prev = new Date(y, m - 2, 1);
      store.update({ miniCalMonth: DateUtils.toISODate(prev).slice(0, 7) });
    });

    $("#miniCalNextBtn").addEventListener("click", () => {
      const [y, m] = store.get().miniCalMonth.split("-").map(Number);
      const next = new Date(y, m, 1);
      store.update({ miniCalMonth: DateUtils.toISODate(next).slice(0, 7) });
    });

    $("#miniCalGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-date]");
      if (!btn) return;
      const iso = btn.dataset.pickDate;
      store.update({ selectedDate: iso, miniCalMonth: iso.slice(0, 7) });
      if (window.innerWidth <= COMPACT_BREAKPOINT) {
        closeMobileSidebar();
      }
    });

    $("#categoryFilterList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-toggle-cat]");
      if (!btn) return;
      const catId = btn.dataset.toggleCat;
      store.update((prev) => {
        const exists = prev.visibleCategories.includes(catId);
        const nextCats = exists
          ? prev.visibleCategories.filter((c) => c !== catId)
          : [...prev.visibleCategories, catId];
        return { ...prev, visibleCategories: nextCats };
      });
    });

    $("#calColumnsGrid").addEventListener("click", (e) => {
      const evEl = e.target.closest(".cal-event");
      if (evEl) {
        const ev = store.get().events.find((item) => item.id === evEl.dataset.eventId);
        if (ev) openEventModal({ event: ev });
        return;
      }

      const cellEl = e.target.closest(".hour-cell-bg");
      if (cellEl) {
        openEventModal({
          defaultDate: cellEl.dataset.slotDate,
          defaultStart: cellEl.dataset.slotHour,
        });
      }
    });

    $("#monthCellsGrid").addEventListener("click", (e) => {
      const evPill = e.target.closest(".month-event-pill");
      if (evPill) {
        const ev = store.get().events.find((item) => item.id === evPill.dataset.eventId);
        if (ev) openEventModal({ event: ev });
        return;
      }

      const cell = e.target.closest("[data-month-cell-date]");
      if (cell) {
        store.update({ selectedDate: cell.dataset.monthCellDate, viewMode: "day" });
      }
    });

    $("#dailyScratchpadInput").addEventListener("input", (e) => {
      const dateKey = store.get().selectedDate;
      const val = e.target.value;
      store.update((prev) => ({
        ...prev,
        scratchpads: { ...prev.scratchpads, [dateKey]: val },
      }));
    });

    function getAuthRedirectUrl() {
      if (!/^https?:$/i.test(window.location.protocol)) return undefined;
      const cleanPath = window.location.pathname.replace(/\/index\.html$/i, "/");
      return `${window.location.origin}${cleanPath}`;
    }

    async function ensureSupabaseReady() {
      const urlVal = $("#sbUrlInput").value.trim();
      const keyVal = $("#sbKeyInput").value.trim();
      const current = store.getSupabaseConfig();
      const normalizedInput = normalizeSupabaseUrl(urlVal);

      if (
        !store.supabase ||
        (urlVal && normalizedInput !== current.url) ||
        (keyVal && keyVal !== current.anonKey)
      ) {
        const res = await store.saveSupabaseConfig(
          urlVal || current.url,
          keyVal || current.anonKey
        );
        if (!res.ok) {
          toast(res.error);
          return false;
        }
        $("#sbUrlInput").value = res.config.url;
        $("#sbKeyInput").value = res.config.anonKey;
      }

      if (!store.supabase) {
        toast("Please save your Supabase Project URL and Publishable Key first");
        return false;
      }
      return true;
    }

    // Cloud Sync & Auth Modal
    $("#cloudSyncBtn").addEventListener("click", openCloudModal);
    $("#closeCloudModalBtn").addEventListener("click", closeCloudModal);
    $("#cloudModal").addEventListener("click", (e) => {
      if (e.target.id === "cloudModal") closeCloudModal();
    });

    $("#supabaseConfigForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const url = $("#sbUrlInput").value;
      const key = $("#sbKeyInput").value;
      const res = await store.saveSupabaseConfig(url, key);
      if (!res.ok) {
        toast(res.error);
        return;
      }
      $("#sbUrlInput").value = res.config.url;
      $("#sbKeyInput").value = res.config.anonKey;
      toast("Supabase credentials saved");
    });

    $("#authLoginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!(await ensureSupabaseReady())) return;

      const email = $("#authEmailInput").value.trim();
      const password = $("#authPasswordInput").value;
      const { error } = await store.supabase.auth.signInWithPassword({ email, password });
      if (error) {
        toast(`Sign in failed: ${error.message}`);
      } else {
        toast("Signed in! Syncing schedule...");
        closeCloudModal();
      }
    });

    $("#signUpSubmitBtn").addEventListener("click", async () => {
      if (!(await ensureSupabaseReady())) return;

      const email = $("#authEmailInput").value.trim();
      const password = $("#authPasswordInput").value;
      if (!email || password.length < 6) {
        toast("Enter a valid email and 6+ character password");
        return;
      }

      const redirectTo = getAuthRedirectUrl();
      const { data, error } = await store.supabase.auth.signUp({
        email,
        password,
        options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
      });

      if (error) {
        toast(`Sign up failed: ${error.message}`);
      } else if (data?.session) {
        toast("Account created & signed in! Syncing schedule...");
        closeCloudModal();
      } else {
        toast("Account created! Confirm via email link, then sign in.");
      }
    });

    $("#forceSyncNowBtn").addEventListener("click", async () => {
      const res = await store.syncNow();
      if (res.ok) {
        toast("Schedule synced with cloud");
      } else {
        toast(`Sync failed: ${res.error}`);
      }
    });

    $("#signOutBtn").addEventListener("click", async () => {
      if (store.supabase) {
        await store.supabase.auth.signOut();
      }
      store.user = null;
      store.hasPendingPush = false;
      store.lastError = null;
      store.setSyncStatus("offline");
      toast("Signed out (switched to local mode)");
      closeCloudModal();
    });

    // Top Bar & Modal Actions
    $("#newEventBtn").addEventListener("click", () => openEventModal());
    $("#newTaskBtn").addEventListener("click", () => openTaskModal());
    $("#quickAddInboxBtn").addEventListener("click", () => {
      closeMobileSidebar();
      openTaskModal();
    });
    $("#orgAddTaskBtn").addEventListener("click", () => openTaskModal());
    $("#exportIcsBtn").addEventListener("click", exportScheduleToICS);
    $("#globalSearchInput").addEventListener("input", () => renderApp(store.get()));

    $("#closeEventModalBtn").addEventListener("click", closeEventModal);
    $("#cancelEventBtn").addEventListener("click", closeEventModal);

    $("#eventForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#eventIdInput").value;
      const saveRoutine = $("#saveAsRoutineCheckbox").checked;
      const validation = validateEventInput({
        id: id || undefined,
        title: $("#eventTitleInput").value,
        date: $("#eventDateInput").value,
        category: $("#eventCategoryInput").value,
        start: $("#eventStartInput").value,
        end: $("#eventEndInput").value,
        location: $("#eventLocationInput").value,
        notes: $("#eventNotesInput").value,
        completed: $("#eventCompletedCheckbox").checked,
      });

      if (!validation.ok) {
        toast(validation.error);
        return;
      }

      const validEvent = validation.event;
      store.update((prev) => {
        const nextEvents = id
          ? prev.events.map((ev) => (ev.id === id ? validEvent : ev))
          : [...prev.events, validEvent];

        const nextRoutines = saveRoutine
          ? [
              ...prev.routines,
              {
                id: `rtn-${Date.now()}`,
                title: validEvent.title,
                start: validEvent.start,
                end: validEvent.end,
                category: validEvent.category,
                notes: validEvent.notes,
              },
            ]
          : prev.routines;

        return { ...prev, events: nextEvents, routines: nextRoutines };
      });

      closeEventModal();
      toast(id ? "Event updated" : "Time block scheduled");
    });

    $("#deleteEventBtn").addEventListener("click", () => {
      const id = $("#eventIdInput").value;
      if (!id) return;
      store.update((prev) => ({
        ...prev,
        events: prev.events.filter((ev) => ev.id !== id),
        tasks: prev.tasks.map((t) =>
          t.scheduledEventId === id ? { ...t, scheduledEventId: null } : t
        ),
      }));
      closeEventModal();
      toast("Event deleted");
    });

    $("#closeTaskModalBtn").addEventListener("click", closeTaskModal);
    $("#cancelTaskBtn").addEventListener("click", closeTaskModal);

    $("#taskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#taskIdInput").value;
      const title = $("#taskTitleInput").value.trim();
      const category = $("#taskCategoryInput").value;
      const priority = $("#taskPriorityInput").value;
      const duration = Number($("#taskDurationInput").value) || 60;
      const rawSubs = $("#taskSubtasksInput")
        .value.split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      if (!title) return;

      store.update((prev) => {
        if (id) {
          return {
            ...prev,
            tasks: prev.tasks.map((t) => {
              if (t.id !== id) return t;
              const existingMap = new Map((t.subtasks || []).map((s) => [s.text, s.done]));
              const subtasks = rawSubs.map((text, idx) => ({
                id: `st-${Date.now()}-${idx}`,
                text,
                done: existingMap.get(text) || false,
              }));
              return { ...t, title, category, priority, duration, subtasks };
            }),
          };
        }

        const subtasks = rawSubs.map((text, idx) => ({
          id: `st-${Date.now()}-${idx}`,
          text,
          done: false,
        }));
        return {
          ...prev,
          tasks: [
            {
              id: `tsk-${Date.now()}`,
              title,
              category,
              priority,
              duration,
              scheduledEventId: null,
              completed: false,
              subtasks,
            },
            ...prev.tasks,
          ],
        };
      });

      closeTaskModal();
      toast(id ? "Task updated" : "Task created");
    });

    $("#deleteTaskBtn").addEventListener("click", () => {
      const id = $("#taskIdInput").value;
      if (!id) return;
      store.update((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
      closeTaskModal();
      toast("Task deleted");
    });

    $("#inlineTaskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const titleInput = $("#inlineTaskTitle");
      const title = titleInput.value.trim();
      if (!title) return;

      const category = $("#inlineTaskCategory").value;
      const priority = $("#inlineTaskPriority").value;

      store.update((prev) => ({
        ...prev,
        tasks: [
          {
            id: `tsk-${Date.now()}`,
            title,
            category,
            priority,
            duration: 60,
            scheduledEventId: null,
            completed: false,
            subtasks: [],
          },
          ...prev.tasks,
        ],
      }));

      titleInput.value = "";
      toast("Task added");
    });

    $$(".org-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.update({ taskFilter: btn.dataset.taskFilter });
      });
    });

    document.addEventListener("click", (e) => {
      const toggleTaskBtn = e.target.closest("[data-toggle-task]");
      if (toggleTaskBtn) {
        const taskId = toggleTaskBtn.dataset.toggleTask;
        store.update((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId ? { ...t, completed: !t.completed } : t
          ),
        }));
        return;
      }

      const editTaskBtn = e.target.closest(".edit-task-btn");
      if (editTaskBtn) {
        const task = store.get().tasks.find((t) => t.id === editTaskBtn.dataset.taskId);
        if (task) openTaskModal(task);
        return;
      }

      const scheduleBtn = e.target.closest(".schedule-task-now-btn");
      if (scheduleBtn) {
        const task = store.get().tasks.find((t) => t.id === scheduleBtn.dataset.taskId);
        if (!task) return;
        const targetDate = store.get().selectedDate;
        const newEventId = `ev-${Date.now()}`;
        const start = "10:00";
        const end = DateUtils.minutesToTime(
          DateUtils.timeToMinutes(start) + (task.duration || 60)
        );

        store.update((prev) => ({
          ...prev,
          events: [
            ...prev.events,
            {
              id: newEventId,
              title: task.title,
              date: targetDate,
              start,
              end,
              category: task.category,
              location: "",
              notes: "Scheduled from Task List",
              completed: false,
            },
          ],
          tasks: prev.tasks.map((t) =>
            t.id === task.id ? { ...t, scheduledEventId: newEventId } : t
          ),
          viewMode: "day",
        }));
        closeMobileSidebar();
        toast(`Scheduled "${task.title}" on ${targetDate}`);
        return;
      }

      const applyRoutineBtn = e.target.closest(".apply-routine-btn");
      if (applyRoutineBtn) {
        const rtn = store.get().routines.find((r) => r.id === applyRoutineBtn.dataset.routineId);
        if (!rtn) return;
        const targetDate = store.get().selectedDate;

        store.update((prev) => ({
          ...prev,
          events: [
            ...prev.events,
            {
              id: `ev-${Date.now()}`,
              title: rtn.title,
              date: targetDate,
              start: rtn.start,
              end: rtn.end,
              category: rtn.category,
              location: "",
              notes: rtn.notes || "",
              completed: false,
            },
          ],
        }));
        toast(`Applied routine "${rtn.title}" to ${targetDate}`);
        return;
      }

      const delRoutineBtn = e.target.closest(".delete-routine-btn");
      if (delRoutineBtn) {
        const rtnId = delRoutineBtn.dataset.routineId;
        store.update((prev) => ({
          ...prev,
          routines: prev.routines.filter((r) => r.id !== rtnId),
        }));
        toast("Routine removed");
      }
    });

    document.addEventListener("change", (e) => {
      const cb = e.target.closest(".subtask-toggle-cb");
      if (!cb) return;
      const { taskId, subtaskId } = cb.dataset;
      store.update((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            subtasks: t.subtasks.map((s) =>
              s.id === subtaskId ? { ...s, done: cb.checked } : s
            ),
          };
        }),
      }));
    });

    $("#exportJsonBackupBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(store.get(), null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `jka-schedule-reminder-backup-${DateUtils.toISODate(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast("JSON backup downloaded");
    });

    $("#importJsonBackupInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const restored = parseBackupJSON(text);
        store.update(restored);
        toast("Schedule restored from backup");
      } catch {
        toast("Invalid JSON backup file");
      } finally {
        e.target.value = "";
      }
    });

    $("#resetAllDataBtn").addEventListener("click", () => {
      if (
        !window.confirm(
          "Remove all data including events, tasks, routines, and daily notes? This action cannot be undone."
        )
      ) {
        return;
      }
      store.reset();
      toast("All schedule data removed");
    });

    $("#eventModal").addEventListener("click", (e) => {
      if (e.target.id === "eventModal") closeEventModal();
    });
    $("#taskModal").addEventListener("click", (e) => {
      if (e.target.id === "taskModal") closeTaskModal();
    });

    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "Escape") {
        closeEventModal();
        closeTaskModal();
        closeCloudModal();
        closeMobileSidebar();
        return;
      }

      if (isTyping) return;

      const key = e.key.toLowerCase();
      if (key === "t") $("#todayBtn").click();
      else if (key === "w") store.update({ viewMode: "week" });
      else if (key === "d") store.update({ viewMode: "day" });
      else if (key === "m") store.update({ viewMode: "month" });
      else if (key === "a") store.update({ viewMode: "organizer" });
      else if (key === "n") {
        e.preventDefault();
        openEventModal();
      } else if (e.key === "/") {
        e.preventDefault();
        $("#globalSearchInput").focus();
      } else if (e.key === "ArrowLeft") {
        navigateRange(-1);
      } else if (e.key === "ArrowRight") {
        navigateRange(1);
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && store.user) {
        store.syncNow();
      }
    });

    window.addEventListener("focus", () => {
      if (store.user) store.syncNow();
    });

    window.addEventListener("online", () => {
      if (store.user) store.syncNow();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const shortTz = tz.split("/").pop().replace(/_/g, " ");
      $("#timezoneLabel").textContent = shortTz.slice(0, 7).toUpperCase();
    } catch (_) {}

    setupCalendarDragAndDrop();
    bindAppEvents();
    store.subscribe(renderApp);
    renderApp(store.get());

    const scrollBody = $("#calScrollBody");
    if (scrollBody) {
      scrollBody.scrollTop = (8 - START_HOUR) * HOUR_HEIGHT;
    }

    setInterval(() => {
      const mode = store.get().viewMode;
      if (mode === "week" || mode === "day") {
        renderApp(store.get());
      }
    }, 60000);
  });
})();
