import { calendarFile } from './calendar.mjs';

const $ = id => document.getElementById(id);
const key = 'fomo.events.v1';
let entries = [];
let completed = false;
let editId = null;
let original = null;
let temp = false;
const warning = 'Changes are temporary. Export open items before leaving this page.';
function report(message = '') {
  $('status').textContent = [message, temp ? warning : ''].filter(Boolean).join(' ');
}
try {
  original = localStorage.getItem(key);
  const stored = JSON.parse(original ?? '[]');
  if (!Array.isArray(stored)) throw new Error();
  if (stored.length) calendarFile(stored);
  entries = stored;
} catch {
  temp = true;
  report('Saved data could not be opened. The original is untouched.');
}

function save(next, message) {
  if (!temp) {
    try {
      if (localStorage.getItem(key) !== original) {
        report('This list changed in another tab. Reload before editing to avoid overwriting those changes.');
        return false;
      }
      const value = JSON.stringify(next);
      localStorage.setItem(key, value);
      original = value;
    } catch {
      temp = true;
    }
  }
  entries = next;
  report(message);
  return true;
}

function localTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function syncKind() {
  $('span').hidden = $('kind').value === 'Deadline';
  $('minutes').disabled = $('span').hidden;
}
function reset() {
  editId = null;
  $('editor').reset();
  $('when').value = localTime(new Date(Math.ceil((Date.now() + 3600000) / 900000) * 900000));
  $('heading').textContent = 'Add to your list';
  $('add').textContent = 'Add item';
  $('cancel').hidden = true;
  syncKind();
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function action(label, handler) {
  const button = node('button', label);
  button.onclick = handler;
  return button;
}
function edit(item) {
  editId = item.id;
  $('title').value = item.title;
  $('when').value = localTime(new Date(item.start));
  $('kind').value = item.kind;
  $('minutes').value = item.kind === 'Deadline' ? 60 : item.minutes;
  $('heading').textContent = 'Edit item';
  $('add').textContent = 'Save changes';
  $('cancel').hidden = false;
  syncKind();
  $('title').focus();
}
function draw() {
  const list = $('list');
  list.replaceChildren();
  const open = entries.filter(e => !e.done);
  $('open').textContent = 'Open (' + open.length + ')';
  $('done').textContent = 'Completed (' + (entries.length - open.length) + ')';
  $('open').setAttribute('aria-pressed', String(!completed));
  $('done').setAttribute('aria-pressed', String(completed));
  $('export').disabled = !open.length;
  const rows = entries.filter(e => e.done === completed).sort((a,b) => a.start.localeCompare(b.start));
  if (!rows.length) {
    const empty = node('div', '');
    empty.className = 'empty';
    empty.append(node('h2', completed ? 'Nothing completed yet' : 'Your list is clear'));
    if (!completed) {
      empty.append(node('p', 'Have a meetup or an application deadline coming up?'),
        action('Plan an item', () => { reset(); $('title').focus(); }));
    }
    list.append(empty);
  }
  for (const item of rows) {
    const row = document.createElement('article');
    const start = new Date(item.start);
    const when = start.toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'});
    const buttons = document.createElement('div');
    buttons.className = 'actions';
    const toggle = action(completed ? 'Reopen' : 'Complete', () => {
      if (!save(entries.map(e => e.id === item.id ? {...e, done: !e.done} : e),
                completed ? 'Item reopened.' : 'Item completed.')) return;
      if (editId === item.id) reset();
      draw();
      $(completed ? 'done' : 'open').focus();
    });
    buttons.append(toggle, action('Edit', () => edit(item)), action('Remove', () => {
      if (!confirm('Remove ' + item.title + '?')) return;
      if (!save(entries.filter(e => e.id !== item.id), 'Item removed.')) return;
      if (editId === item.id) reset();
      draw();
      $(completed ? 'done' : 'open').focus();
    }));
    row.append(node('small', item.kind + ' / ' + when + (item.kind === 'Event' ? ' / ' + item.minutes + ' min' : '')),
      node('h3', item.title), buttons);
    list.append(row);
  }
}

$('kind').onchange = syncKind;
$('cancel').onclick = () => { reset(); $('title').focus(); };
$('open').onclick = () => { completed = false; draw(); };
$('done').onclick = () => { completed = true; draw(); };
$('editor').onsubmit = event => {
  event.preventDefault();
  const title = $('title').value.trim();
  if (!title) { report('Enter a title.'); $('title').focus(); return; }
  const date = new Date($('when').value);
  if (!Number.isFinite(date.getTime()) || localTime(date) !== $('when').value) {
    report('Choose a valid local time.'); $('when').focus(); return;
  }
  const kind = $('kind').value;
  const item = {
    id: editId ?? crypto.randomUUID(), title, kind, start: date.toISOString(),
    minutes: kind === 'Deadline' ? 1 : Number($('minutes').value),
    done: entries.find(e => e.id === editId)?.done ?? false,
  };
  const next = editId ? entries.map(e => e.id === editId ? item : e) : [...entries, item];
  if (!save(next, editId ? 'Changes saved.' : 'Item added.')) return;
  completed = item.done;
  reset();
  draw();
  $('title').focus();
};
$('export').onclick = () => {
  const file = calendarFile(entries.filter(e => !e.done));
  const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = 'fomo.ics';
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  report('Import fomo.ics in your calendar and check the reminder settings.');
};
$('today').textContent = new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
$('zone').textContent = 'Local time / ' + Intl.DateTimeFormat().resolvedOptions().timeZone;
reset();
draw();
