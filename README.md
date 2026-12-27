# Fomo

[Track events and deadlines](https://ankushsingh21123-blip.github.io/fomo/) in your browser. Add an event with its duration or a deadline, check off completed items and export open items to an iCalendar file.

The page saves this list in local storage for the current browser profile. Anyone using the same profile can read it. If storage is blocked, the page warns you that changes only last until you reload. It makes no account or calendar connections.

## Calendar reminders

Import fomo.ics into your calendar application. Events use your chosen local date and time, exported as UTC. Deadlines are one-minute calendar entries. Each entry requests an alert 30 minutes in advance. Your calendar application controls whether imported alerts are honored. The page itself sends no notifications. Export creates a snapshot, and later changes do not sync.

## Development

    node --test tests/calendar.test.mjs
    python -m http.server 8000 --directory docs

Visit http://localhost:8000/. No build step or third-party dependencies are needed.
