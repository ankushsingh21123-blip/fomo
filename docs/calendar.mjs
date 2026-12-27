// RFC 5545 content lines are limited to 75 UTF-8 octets, including the
// continuation space. Iterating by code point keeps each character intact.
const encoder = new TextEncoder();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const utcDate = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d{1,3})?Z$/;

function fold(line) {
  let result = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    result += char;
    bytes += size;
  }
  return result;
}

function escapeText(text) {
  return text.replace(/[\\,;]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
}

function timestamp(date) {
  // iCalendar UTC timestamps have whole-second precision and four-digit years.
  if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
    throw new RangeError("Calendar dates must be within years 0001 through 9999.");
  }
  return date.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
}

function eventLines(event, stamp, ids) {
  if (!event || typeof event.id !== "string" || !uuid.test(event.id)) {
    throw new TypeError("Each event needs a UUID.");
  }
  const id = event.id.toLowerCase();
  if (ids.has(id)) throw new RangeError("Duplicate event ID.");
  ids.add(id);
  const { title, start, minutes, kind, done } = event;
  if (typeof title !== "string" || !title.trim() || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uD800-\uDFFF]/u.test(title)) {
    throw new TypeError("An event needs a nonempty, valid text title.");
  }
  if ((kind !== "Event" && kind !== "Deadline") || typeof done !== "boolean") {
    throw new TypeError("Invalid event kind or completion flag.");
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    throw new RangeError("Duration must be 1 to 1440 whole minutes.");
  }
  const match = typeof start === "string" && utcDate.exec(start);
  const from = match && new Date(start);
  // Reject impossible dates that JavaScript would silently move to a later day.
  if (!from || !Number.isFinite(from.getTime()) || from.toISOString().slice(0, 19) !== match[1]) {
    throw new RangeError("Start must be a valid ISO date and time in UTC ending in Z.");
  }
  const to = new Date(from.getTime() + minutes * 60000);
  const label = escapeText(title);
  return [
    "BEGIN:VEVENT",
    "UID:" + id + "@fomo.local",
    "DTSTAMP:" + stamp,
    "DTSTART:" + timestamp(from),
    "DTEND:" + timestamp(to),
    "CATEGORIES:" + kind,
    "SUMMARY:" + label,
    "BEGIN:VALARM",
    "TRIGGER:-PT30M",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + label,
    "END:VALARM",
    "END:VEVENT",
  ];
}

// The caller chooses which events to export. No storage or network access.
export function calendarFile(events) {
  if (!Array.isArray(events) || events.length === 0) {
    throw new TypeError("Select at least one event to export.");
  }
  const stamp = timestamp(new Date());
  const ids = new Set();
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Fomo//Local Calendar//EN"];
  for (const event of events) lines.push(...eventLines(event, stamp, ids));
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
