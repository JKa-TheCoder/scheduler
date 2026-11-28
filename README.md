# JKa’s Schedule & Reminder

A modular, responsive HTML, CSS, and vanilla JavaScript time-blocking schedule, task organizer, and daily routine planner with optional Supabase cloud sync.

## Project Structure

```text
#2_Vibe_Coding/
├── index.html          # App shell, sidebar, workspace views, and modals
├── css/
│   └── styles.css      # Light/dark theme tokens, 2D sticky grid, responsive rules
├── js/
│   ├── store.js        # Seed data, DateUtils, overlap layout, ICS/JSON helpers, CloudOrganizerStore
│   ├── views.js        # View renderers for mini calendar, Week/Day grid, Month, and Tasks & Routines
│   └── app.js          # Drag-and-drop engine, modal handlers, shortcuts, and app init
├── tests/
│   └── store.test.js   # Unit tests using Node's built-in test runner
└── package.json        # Convenience scripts (`npm start`, `npm test`)
```

## Getting Started

Start a local static server:

```bash
npm start
# or directly:
python3 -m http.server 8080
```

Then open <http://localhost:8080> in your browser.

## Features

- **4 Views:** Week time-grid, Day split view (with Daily Focus Summary, One-Click Routines, and Daily Scratchpad), Month overview, and **Tasks & Routines** organizer
- **Drag-and-Drop Time-Blocking:** Drag existing events to reschedule (15-minute snap) or drag unscheduled tasks from the sidebar directly onto the calendar grid
- **5 Focus Categories:** Deep Work, Meetings & Calls, Personal & Errands, Health & Fitness, and Learning & Reading
- **Task & Routine Management:** Subtask checklists, priority levels, estimated duration, and saving events as reusable Routine Templates
- **Import / Export:** `.ics` calendar export, full JSON backup export/import, and Reset All Data
- **Optional Cloud Sync:** Configure Supabase URL & Anon Key in the **Local Only / Cloud Sync** modal for cross-device sync
- **Keyboard Shortcuts:** `T` (today), `W` (week), `D` (day), `M` (month), `A` (tasks & routines), `N` (new event), `/` (search), `Left`/`Right` arrows, `Escape`

## Running Tests

```bash
npm test
```
