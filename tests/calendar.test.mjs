import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarFile } from "../docs/calendar.mjs";

const event = Object.freeze({
  id: "2bfb357a-7f7a-4125-bbaa-a108ea466888",
  title: "Example workshop",
  start: "2028-02-29T23:45:03.999Z",
  minutes: 30,
  kind: "Event",
  done: false,
});
const unfold = text => text.replace(/\r\n /g, "");

test("UTC start and end cross leap-day midnight, independent of the device zone", () => {
  const file = calendarFile([event]);
  assert.ok(file.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:"));
  assert.ok(file.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  assert.doesNotMatch(file.replaceAll("\r\n", ""), /[\n\r]/);
  assert.match(file, /DTSTAMP:\d{8}T\d{6}Z\r\n/);
  assert.match(file, /DTSTART:20280229T234503Z\r\nDTEND:20280301T001503Z/);
  assert.ok(file.includes("CATEGORIES:Event\r\nSUMMARY:Example workshop\r\n"));
});

test("each selection has one 30-minute display alarm and a stable unique identity", () => {
  const deadline = { ...event, id: "9bcda056-0f50-4e46-b9a1-cbdb8e474c48",
    title: "Send application", start: "2027-12-31T00:00:00Z", minutes: 1440, kind: "Deadline" };
  const file = calendarFile([deadline, event]);
  const updated = calendarFile([{ ...event, title: "Edited title", minutes: 1 }]);
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 2);
  assert.equal(file.match(/BEGIN:VALARM\r\nTRIGGER:-PT30M\r\nACTION:DISPLAY\r\nDESCRIPTION:/g).length, 2);
  assert.ok(file.includes("DTEND:20280101T000000Z\r\nCATEGORIES:Deadline"));
  assert.ok(updated.includes("DTEND:20280229T234603Z"));
  const ids = file.match(/^UID:.+$/gm);
  assert.notEqual(ids[0], ids[1]);
  assert.ok(updated.includes(ids[1]));
});

test("long multilingual titles fold at 75 UTF-8 bytes and unfold losslessly", () => {
  const title = "x".repeat(67) + "🗓️ నమస్కారం ಕನ್ನಡ हिंदी café ".repeat(9);
  const file = calendarFile([{ ...event, title }]);
  assert.ok(file.includes("\r\n "));
  for (const line of file.split("\r\n")) {
    assert.ok(Buffer.byteLength(line, "utf8") <= 75);
    assert.equal(Buffer.from(line).toString(), line);
  }
  assert.ok(unfold(file).includes("SUMMARY:" + title + "\r\n"));
  assert.ok(unfold(file).includes("DESCRIPTION:" + title + "\r\n"));
});

test("punctuation and multiline text remain inside the summary and alarm", () => {
  const title = "A, B; C\\D\r\nBEGIN:VEVENT\nNext\rLast";
  const file = unfold(calendarFile([{ ...event, title }]));
  const escaped = "A\\, B\\; C\\\\D\\nBEGIN:VEVENT\\nNext\\nLast";
  assert.ok(file.includes("SUMMARY:" + escaped + "\r\n"));
  assert.ok(file.includes("DESCRIPTION:" + escaped + "\r\n"));
  assert.equal(file.match(/^BEGIN:VEVENT/gm).length, 1);
});

test("invalid input cannot silently produce a partial or malformed calendar", () => {
  for (const bad of [null, [], {}, [null], [event, { ...event, id: event.id.toUpperCase() }]]) {
    assert.throws(() => calendarFile(bad));
  }
  for (const patch of [
    { id: "invalid" }, { title: "  " }, { title: "x\u0000" }, { title: "\ud800" },
    { start: "2027-02-29T12:00:00Z" }, { start: "2027-10-02T09:00:00" },
    { start: "9999-12-31T23:55:00Z" }, { kind: "Other" }, { done: "false" },
    { minutes: true }, { minutes: 1.5 }, { minutes: 0 }, { minutes: 1441 },
  ]) assert.throws(() => calendarFile([{ ...event, ...patch }]));
});
