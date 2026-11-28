(function (root) {
  "use strict";

  const {
    START_HOUR,
    END_HOUR,
    HOUR_HEIGHT,
    CATEGORIES,
    DateUtils,
    computeEventLayout,
  } = root.SchedulerStore;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMiniCalendar(state) {
    const [yearStr, monthStr] = state.miniCalMonth.split("-");
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;

    const firstOfMonth = new Date(year, monthIndex, 1);
    const monthLabel = firstOfMonth.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });

    const gridStart = DateUtils.addDays(firstOfMonth, -firstOfMonth.getDay());
    const todayISO = DateUtils.toISODate(new Date());
    const eventDates = new Set(state.events.map((e) => e.date));

    const dows = ["S", "M", "T", "W", "T", "F", "S"];
    let html = dows.map((d) => `<div class="mini-cal-dow">${d}</div>`).join("");

    for (let i = 0; i < 42; i++) {
      const cellDate = DateUtils.addDays(gridStart, i);
      const iso = DateUtils.toISODate(cellDate);
      const isOther = cellDate.getMonth() !== monthIndex;
      const isToday = iso === todayISO;
      const isSelected = iso === state.selectedDate;
      const hasEvents = eventDates.has(iso);

      html += `
        <button
          type="button"
          class="mini-cal-day tabular-nums ${isOther ? "other-month" : ""} ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}"
          data-pick-date="${iso}"
        >
          <span>${cellDate.getDate()}</span>
          ${hasEvents ? '<span class="mini-cal-dot"></span>' : ""}
        </button>
      `;
    }

    return { monthLabel, gridHtml: html };
  }

  function renderSidebarCategories(state) {
    return CATEGORIES.map((cat) => {
      const isVisible = state.visibleCategories.includes(cat.id);
      const count = state.events.filter((e) => e.category === cat.id).length;
      return `
        <button type="button" class="category-toggle ${isVisible ? "" : "muted-cat"}" data-toggle-cat="${cat.id}">
          <span class="flex items-center gap-2">
            <span class="cat-swatch" style="background:${cat.color};"></span>
            <span>${escapeHtml(cat.label)}</span>
          </span>
          <span class="text-xs text-muted tabular-nums">${count}</span>
        </button>
      `;
    }).join("");
  }

  function renderSidebarInbox(state) {
    const unscheduled = state.tasks.filter((t) => !t.completed && !t.scheduledEventId);
    if (unscheduled.length === 0) {
      return '<div class="text-xs text-muted" style="padding:0.5rem 0;">All tasks scheduled or completed!</div>';
    }

    return unscheduled
      .map((task) => {
        const catObj = CATEGORIES.find((c) => c.id === task.category) || CATEGORIES[0];
        return `
          <div
            class="draggable-task-chip"
            draggable="true"
            data-drag-type="task"
            data-task-id="${escapeHtml(task.id)}"
            style="border-left-color:${catObj.color};"
            title="Drag onto calendar or click + Block to schedule (${task.duration}m)"
          >
            <div class="font-medium" style="margin-bottom:4px;">${escapeHtml(task.title)}</div>
            <div class="flex items-center justify-between text-xs text-muted">
              <span>${escapeHtml(catObj.label)} &middot; ${task.duration}m</span>
              <button type="button" class="chip-block-btn schedule-task-now-btn" data-task-id="${escapeHtml(task.id)}">+ Block</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function buildTimeGridViewModel(state, searchQuery) {
    const isDayMode = state.viewMode === "day";
    const selectedDateObj = DateUtils.fromISODate(state.selectedDate);
    const todayISO = DateUtils.toISODate(new Date());

    const daysToRender = [];
    if (isDayMode) {
      daysToRender.push(selectedDateObj);
    } else {
      const weekStart = DateUtils.startOfWeek(selectedDateObj);
      for (let i = 0; i < 7; i++) {
        daysToRender.push(DateUtils.addDays(weekStart, i));
      }
    }

    let rangeHeading = "";
    if (isDayMode) {
      rangeHeading = selectedDateObj.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } else {
      const first = daysToRender[0];
      const last = daysToRender[6];
      const sameMonth = first.getMonth() === last.getMonth();
      rangeHeading = sameMonth
        ? first.toLocaleDateString(undefined, { month: "long", year: "numeric" })
        : `${first.toLocaleDateString(undefined, { month: "short" })} – ${last.toLocaleDateString(undefined, {
            month: "short",
            year: "numeric",
          })}`;
    }

    const daysHeaderHtml = daysToRender
      .map((d) => {
        const iso = DateUtils.toISODate(d);
        const isToday = iso === todayISO;
        const dow = d.toLocaleDateString(undefined, { weekday: "short" });
        return `
          <div class="cal-day-head-cell ${isToday ? "is-today" : ""}">
            <span class="cal-day-name text-xs text-secondary">${dow}</span>
            <span class="cal-day-num tabular-nums">${d.getDate()}</span>
          </div>
        `;
      })
      .join("");

    let gutterHtml = "";
    for (let h = START_HOUR; h < END_HOUR; h++) {
      const label = h === 12 ? "12 PM" : h > 12 ? `${h - 12} PM` : `${h} AM`;
      gutterHtml += `
        <div class="time-gutter-slot">
          <span class="time-gutter-label tabular-nums">${h === START_HOUR ? "" : label}</span>
        </div>
      `;
    }

    const q = searchQuery.toLowerCase().trim();
    const visibleEvents = state.events.filter((ev) => {
      if (!state.visibleCategories.includes(ev.category)) return false;
      if (
        q &&
        !ev.title.toLowerCase().includes(q) &&
        !(ev.notes || "").toLowerCase().includes(q) &&
        !(ev.location || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const columnsHtml = daysToRender
      .map((d) => {
        const iso = DateUtils.toISODate(d);
        const isWeekend = d.getDay() === 0 || d.getDay() === 6;
        const isToday = iso === todayISO;

        let hourCells = "";
        for (let h = START_HOUR; h < END_HOUR; h++) {
          const hh = String(h).padStart(2, "0");
          hourCells += `<div class="hour-cell-bg" data-slot-date="${iso}" data-slot-hour="${hh}:00"></div>`;
        }

        let nowLineHtml = "";
        if (isToday && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60) {
          const topPx = (nowMinutes - START_HOUR * 60) * (HOUR_HEIGHT / 60);
          nowLineHtml = `<div class="now-indicator" style="top:${topPx}px;"></div>`;
        }

        const dayEvents = visibleEvents.filter((e) => e.date === iso);
        const laidOut = computeEventLayout(dayEvents);

        const eventsHtml = laidOut
          .map((ev) => {
            const clampedStart = Math.max(ev.startMin, START_HOUR * 60);
            const clampedEnd = Math.min(ev.endMin, END_HOUR * 60);
            if (clampedEnd <= clampedStart) return "";

            const topPx = (clampedStart - START_HOUR * 60) * (HOUR_HEIGHT / 60);
            const heightPx = Math.max((clampedEnd - clampedStart) * (HOUR_HEIGHT / 60) - 2, 22);

            return `
              <div
                class="cal-event ${ev.completed ? "completed-event" : ""}"
                draggable="true"
                data-drag-type="event"
                data-event-id="${escapeHtml(ev.id)}"
                data-category="${escapeHtml(ev.category)}"
                style="top:${topPx}px; height:${heightPx}px; left:calc(${ev.leftPct}% + 2px); width:calc(${ev.widthPct}% - 4px);"
                title="${escapeHtml(ev.title)} (${DateUtils.formatDisplayTime(ev.start)} - ${DateUtils.formatDisplayTime(ev.end)})"
              >
                <div class="cal-event-title">${escapeHtml(ev.title)}</div>
                ${
                  heightPx >= 36
                    ? `<div class="cal-event-time tabular-nums">${DateUtils.formatDisplayTime(ev.start)} &ndash; ${DateUtils.formatDisplayTime(ev.end)}</div>`
                    : ""
                }
              </div>
            `;
          })
          .join("");

        return `
          <div class="day-column ${isWeekend ? "weekend" : ""}" data-column-date="${iso}">
            ${hourCells}
            ${nowLineHtml}
            ${eventsHtml}
          </div>
        `;
      })
      .join("");

    let daySummary = null;
    if (isDayMode) {
      const dayEvents = visibleEvents.filter((e) => e.date === state.selectedDate);
      const totalMins = dayEvents.reduce((acc, ev) => {
        return acc + Math.max(0, DateUtils.timeToMinutes(ev.end) - DateUtils.timeToMinutes(ev.start));
      }, 0);

      const quickRoutinesHtml =
        state.routines.length === 0
          ? '<div class="text-xs text-muted">No routines available.</div>'
          : state.routines
              .map(
                (r) => `
            <button type="button" class="btn btn-secondary justify-between text-xs w-full apply-routine-btn" data-routine-id="${escapeHtml(r.id)}">
              <span>${escapeHtml(r.title)}</span>
              <span class="text-muted tabular-nums">${escapeHtml(r.start)}</span>
            </button>
          `
              )
              .join("");

      daySummary = {
        hoursBadge: `${(totalMins / 60).toFixed(1)} hrs scheduled`,
        subtitle: `${dayEvents.length} time block(s) planned for ${selectedDateObj.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })}.`,
        quickRoutinesHtml,
        scratchpadText: state.scratchpads[state.selectedDate] || "",
      };
    }

    return {
      isDayMode,
      rangeHeading,
      daysHeaderHtml,
      gutterHtml,
      columnsHtml,
      daySummary,
    };
  }

  function buildMonthGridViewModel(state, searchQuery) {
    const selectedDateObj = DateUtils.fromISODate(state.selectedDate);
    const year = selectedDateObj.getFullYear();
    const monthIndex = selectedDateObj.getMonth();

    const rangeHeading = selectedDateObj.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });

    const firstOfMonth = new Date(year, monthIndex, 1);
    const gridStart = DateUtils.addDays(firstOfMonth, -firstOfMonth.getDay());
    const todayISO = DateUtils.toISODate(new Date());
    const q = searchQuery.toLowerCase().trim();

    const visibleEvents = state.events.filter((ev) => {
      if (!state.visibleCategories.includes(ev.category)) return false;
      if (q && !ev.title.toLowerCase().includes(q)) return false;
      return true;
    });

    let cellsHtml = "";
    for (let i = 0; i < 42; i++) {
      const cellDate = DateUtils.addDays(gridStart, i);
      const iso = DateUtils.toISODate(cellDate);
      const isOther = cellDate.getMonth() !== monthIndex;
      const isToday = iso === todayISO;
      const dayEvs = visibleEvents
        .filter((e) => e.date === iso)
        .sort((a, b) => a.start.localeCompare(b.start));

      const pills = dayEvs
        .slice(0, 3)
        .map((ev) => {
          const cat = CATEGORIES.find((c) => c.id === ev.category) || CATEGORIES[0];
          return `
            <div class="month-event-pill" data-event-id="${escapeHtml(ev.id)}" style="border-left-color:${cat.color};">
              ${escapeHtml(ev.start)} ${escapeHtml(ev.title)}
            </div>
          `;
        })
        .join("");

      const extra =
        dayEvs.length > 3 ? `<div class="text-xs text-muted">+${dayEvs.length - 3} more</div>` : "";

      cellsHtml += `
        <div class="month-day-cell ${isOther ? "other-month" : ""}" data-month-cell-date="${iso}">
          <div class="flex items-center justify-between">
            <span class="cal-day-num tabular-nums" style="width:24px;height:24px;font-size:0.78rem;${isToday ? "background:var(--brand-primary);color:#fff;" : ""}">
              ${cellDate.getDate()}
            </span>
          </div>
          ${pills}
          ${extra}
        </div>
      `;
    }

    return { rangeHeading, cellsHtml };
  }

  function buildOrganizerViewModel(state, searchQuery) {
    const q = searchQuery.toLowerCase().trim();
    const allTasks = state.tasks;

    const counts = {
      all: allTasks.length,
      unscheduled: allTasks.filter((t) => !t.completed && !t.scheduledEventId).length,
      scheduled: allTasks.filter((t) => !t.completed && Boolean(t.scheduledEventId)).length,
      high: allTasks.filter((t) => !t.completed && t.priority === "high").length,
      completed: allTasks.filter((t) => t.completed).length,
    };

    const filterTitles = {
      all: "All Tasks",
      unscheduled: "Unscheduled Task Inbox",
      scheduled: "Scheduled on Calendar",
      high: "High Priority Focus",
      completed: "Completed Tasks",
    };

    const filtered = allTasks.filter((task) => {
      if (q && !task.title.toLowerCase().includes(q)) return false;
      switch (state.taskFilter) {
        case "unscheduled":
          return !task.completed && !task.scheduledEventId;
        case "scheduled":
          return !task.completed && Boolean(task.scheduledEventId);
        case "high":
          return !task.completed && task.priority === "high";
        case "completed":
          return task.completed;
        default:
          return true;
      }
    });

    const tasksHtml =
      filtered.length === 0
        ? `
          <div class="summary-card text-center" style="padding:2rem;">
            <p class="font-semibold text-base">No tasks in this view</p>
            <p class="text-xs text-secondary" style="margin-top:0.25rem;">Use the input bar above to add a new task or switch filters.</p>
          </div>
        `
        : filtered
            .map((task) => {
              const cat = CATEGORIES.find((c) => c.id === task.category) || CATEGORIES[0];
              const subtasksHtml =
                task.subtasks && task.subtasks.length > 0
                  ? `
                    <div class="subtask-list">
                      ${task.subtasks
                        .map(
                          (st) => `
                          <label class="flex items-center gap-2 text-xs" style="cursor:pointer;">
                            <input type="checkbox" class="subtask-toggle-cb" data-task-id="${escapeHtml(task.id)}" data-subtask-id="${escapeHtml(st.id)}" ${st.done ? "checked" : ""} />
                            <span style="${st.done ? "text-decoration:line-through;color:var(--text-muted);" : ""}">${escapeHtml(st.text)}</span>
                          </label>
                        `
                        )
                        .join("")}
                    </div>
                  `
                  : "";

              return `
                <article class="task-row-card">
                  <div class="task-card-header">
                    <div class="task-card-main">
                      <button type="button" class="task-checkbox ${task.completed ? "checked" : ""}" data-toggle-task="${escapeHtml(task.id)}" aria-label="Complete task">
                        ${task.completed ? "&#10003;" : ""}
                      </button>
                      <div style="min-width:0;flex:1;">
                        <div class="font-semibold text-base" style="word-break:break-word;${task.completed ? "text-decoration:line-through;color:var(--text-muted);" : ""}">
                          ${escapeHtml(task.title)}
                        </div>
                        <div class="flex items-center gap-2 text-xs text-secondary" style="flex-wrap:wrap;margin-top:0.2rem;">
                          <span class="flex items-center gap-1">
                            <span class="cat-swatch" style="background:${cat.color};"></span>
                            ${escapeHtml(cat.label)}
                          </span>
                          <span>&middot;</span>
                          <span class="tabular-nums">${task.duration} mins</span>
                          ${task.scheduledEventId ? '<span style="color:var(--cat-personal);font-weight:600;">&middot; Scheduled</span>' : ""}
                        </div>
                      </div>
                    </div>

                    <div class="task-card-actions">
                      <span class="prio-pill ${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
                      ${
                        !task.completed
                          ? `<button type="button" class="btn btn-secondary text-xs schedule-task-now-btn" data-task-id="${escapeHtml(task.id)}" title="Schedule onto selected date">Schedule</button>`
                          : ""
                      }
                      <button type="button" class="btn btn-ghost text-xs edit-task-btn" data-task-id="${escapeHtml(task.id)}">Edit</button>
                    </div>
                  </div>
                  ${subtasksHtml}
                </article>
              `;
            })
            .join("");

    const routinesHtml =
      state.routines.length === 0
        ? '<div class="text-xs text-muted" style="padding:0.5rem 0;">No routine templates yet. Check "Also save as Routine Template" when creating an event.</div>'
        : state.routines
            .map((rtn) => {
              const cat = CATEGORIES.find((c) => c.id === rtn.category) || CATEGORIES[0];
              return `
                <div class="routine-card">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold text-sm">${escapeHtml(rtn.title)}</span>
                    <span class="cat-swatch" style="background:${cat.color};"></span>
                  </div>
                  <div class="text-xs text-secondary tabular-nums">
                    ${DateUtils.formatDisplayTime(rtn.start)} &ndash; ${DateUtils.formatDisplayTime(rtn.end)}
                  </div>
                  <p class="text-xs text-muted">${escapeHtml(rtn.notes || "")}</p>
                  <div class="flex gap-2" style="margin-top:0.25rem;">
                    <button type="button" class="btn btn-primary text-xs w-full apply-routine-btn" data-routine-id="${escapeHtml(rtn.id)}">
                      Apply to ${escapeHtml(state.selectedDate)}
                    </button>
                    <button type="button" class="btn btn-ghost text-xs delete-routine-btn" data-routine-id="${escapeHtml(rtn.id)}" style="color:var(--prio-high);" aria-label="Delete routine">
                      &#10005;
                    </button>
                  </div>
                </div>
              `;
            })
            .join("");

    return {
      rangeHeading: "Tasks & Daily Routines",
      counts,
      listHeading: filterTitles[state.taskFilter] || "Tasks",
      tasksHtml,
      routinesHtml,
    };
  }

  root.SchedulerViews = {
    renderMiniCalendar,
    renderSidebarCategories,
    renderSidebarInbox,
    buildTimeGridViewModel,
    buildMonthGridViewModel,
    buildOrganizerViewModel,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
