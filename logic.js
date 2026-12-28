// Regole dell'app Passo, riscritte per il monitor. Devono dare lo stesso risultato di Repository.kt, Shifts.kt,
// Entities.kt e Replica.kt: se cambiano lì, vanno cambiate anche qui (prove in logic.test.mjs).

const DAY = 86_400_000;
export const SCHEMA = 1;

/** Data locale → "2026-12-28". */
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** "2026-12-28" → giorni dal 1970, come LocalDate.toEpochDay. */
export const epochDay = (s) => Math.round(Date.parse(s + "T00:00:00Z") / DAY);
export const fromEpochDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
/** 1 = lunedì … 7 = domenica. */
export const weekday = (s) => new Date(s + "T00:00:00Z").getUTCDay() || 7;
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const minuteOf = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
const parse = (s) => { try { const o = JSON.parse(s); return o && typeof o === "object" ? o : null; } catch { return null; } };

// ---------- turni ----------

export const SHIFTS = {
  MORNING: { bit: 1, label: "Mattina", start: 360, end: 840 },
  AFTERNOON: { bit: 2, label: "Pomeriggio", start: 840, end: 1320 },
  REST: { bit: 4, label: "Riposo", start: null, end: null },
  HOLIDAY: { bit: 4, label: "Ferie", start: null, end: null }, // per le attività vale come riposo
  FULL: { bit: 16, label: "Giornata", start: 480, end: 1020 },
};

export function decodeShift(s) {
  const [name, times = ""] = (s || "").split("@");
  const t = SHIFTS[name];
  if (!t) return null;
  if (t.start === null) return { type: name, ...t };
  const m = times.split("-").map(Number);
  return m.length === 2 && m.every(Number.isFinite) && times ? { type: name, ...t, start: m[0], end: m[1] } : { type: name, ...t };
}

export function shiftOn(day, data) {
  for (const r of live(data.shift_overrides)) {
    if (r.f.day === day) { const s = decodeShift(r.f.extra); if (s) return s; }
  }
  const wd = weekday(day);
  for (const r of live(data.shift_templates)) {
    if (r.f.weekday === wd) { const s = decodeShift(r.f.extra); if (s) return s; }
  }
  return decodeShift(wd <= 5 ? "FULL" : "REST");
}

// ---------- attività ----------

const live = (recs) => Object.entries(recs || {}).filter(([, r]) => !r.d).map(([id, r]) => ({ id, ...r }));

function task(id, f) {
  const x = parse(f.extra) || {};
  return {
    id, title: f.title || "", notes: f.notes || "", group: f.group_id || "", position: f.sort_order || 0,
    kind: x.kind || (f.recurrence === "once" ? "SINGLE" : "REPEATING"),
    days: x.days ?? 127, due: f.due_date ? epochDay(f.due_date) : null, daily: !!x.daily,
    flex: f.times_target || 0, period: x.period || "WEEK", shifts: x.shifts ?? 23,
    anchor: x.anchor || "CLOCK", offset: x.offset ?? 30, minute: minuteOf(f.time_of_day), notify: !!f.notify, essential: !!f.essential,
  };
}

const isFlex = (t) => t.kind === "REPEATING" && t.flex > 0;

export function isScheduledOn(t, day, shift) {
  const n = epochDay(day);
  if (t.kind === "SINGLE") return t.due === n;
  if (t.kind === "SCHEDULED") return t.due !== null && (t.daily ? n <= t.due : n === t.due);
  if (!(t.shifts & shift.bit)) return false;
  if (isFlex(t)) return true;
  return t.days === 0 ? t.due === n : !!(t.days & (1 << (weekday(day) - 1)));
}

export function minuteFor(t, shift) {
  if (shift.start === null) return t.minute;
  switch (t.anchor) {
    case "BEFORE_SHIFT": return Math.max(shift.start - t.offset, 0);
    case "AFTER_SHIFT": return Math.min(shift.end + t.offset, 23 * 60 + 59);
    case "DURING_SHIFT": return Math.min(shift.start + t.offset, shift.end);
    default: return t.minute;
  }
}

const flexDefaultMinute = (s) => (s.start !== null && s.start <= 600 ? Math.min(s.end + 60, 22 * 60) : 600);

export function periodStart(day, period) {
  return period === "MONTH" ? day.slice(0, 8) + "01" : fromEpochDay(epochDay(day) - (weekday(day) - 1));
}

const STATUS = { done: "done", started: "started", snoozed: "gone", skipped: "gone" };

/** Le attività di [day] come le mostra l'app. data = { tasks, groups, task_steps, shift_templates, shift_overrides, task_events }. */
export function dayView(day, data) {
  const shift = shiftOn(day, data);
  const n = epochDay(day);
  const byTask = new Map();
  for (const e of live(data.task_events)) {
    const x = parse(e.f.extra) || {};
    if (x.gone) continue;
    const list = byTask.get(e.f.task) || [];
    list.push({ id: e.id, day: e.f.occurrence_date, status: STATUS[e.f.event_type] || "todo", minute: x.min >= 0 ? x.min : null, sched: x.sched !== false, steps: x.steps || [] });
    byTask.set(e.f.task, list);
  }
  const steps = new Map();
  for (const s of live(data.task_steps)) steps.set(s.f.task, [...(steps.get(s.f.task) || []), { id: s.id, title: s.f.title, order: s.f.sort_order || 0 }]);
  const groups = new Map(live(data.groups).map((g) => [g.id, { id: g.id, name: g.f.name, color: g.f.color, order: g.f.sort_order || 0 }]));

  const rows = [];
  for (const r of live(data.tasks)) {
    const t = task(r.id, r.f);
    const events = byTask.get(t.id) || [];
    const today = events.filter((e) => e.day === day);
    const doneBetween = (from, to) => events.filter((e) => e.status === "done" && e.day >= from && e.day <= to).length;
    const base = {
      task: t.id, title: t.title, notes: t.notes, essential: t.essential, position: t.position, group: groups.get(t.group) || null,
      steps: (steps.get(t.id) || []).sort((a, b) => a.order - b.order),
      flex: isFlex(t) ? { done: doneBetween(periodStart(day, t.period), day), goal: t.flex, period: t.period === "MONTH" ? "questo mese" : "questa settimana" } : null,
    };
    for (const e of today) if (e.status !== "gone") rows.push({ ...base, event: e.id, status: e.status, minute: e.minute, doneSteps: e.steps });
    if (today.some((e) => e.sched) || !isScheduledOn(t, day, shift)) continue;
    const yesterday = fromEpochDay(n - 1);
    if (t.kind === "SCHEDULED" && t.daily && doneBetween("0000", yesterday) > 0) continue;
    if (isFlex(t) && doneBetween(periodStart(day, t.period), yesterday) >= t.flex) continue;
    const minute = minuteFor(t, shift) ?? (isFlex(t) && t.notify ? flexDefaultMinute(shift) : null);
    rows.push({ ...base, event: null, status: "todo", minute, doneSteps: [] });
  }
  rows.sort((a, b) => a.position - b.position || (a.minute ?? -1) - (b.minute ?? -1) || a.title.localeCompare(b.title, "it"));
  return { day, shift, rows };
}

/** Quella da mettere in grande: iniziata, poi la prima con un orario già passato, poi la prossima, poi una senza orario. */
export function pickNow(rows, minute) {
  const todo = rows.filter((r) => r.status !== "done");
  const timed = todo.filter((r) => r.minute !== null).sort((a, b) => a.minute - b.minute);
  return todo.find((r) => r.status === "started") || timed.find((r) => r.minute <= minute)
    || timed.find((r) => r.minute <= minute + 60) || todo.find((r) => r.minute === null) || timed[0] || null;
}

// ---------- scrittura ----------

/** Id di un'istanza: lo stesso che calcola l'app (stableId in SyncEngine.kt). */
export async function eventId(taskId, day, sched = true) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`occ|${taskId}|${epochDay(day)}|${sched}`)));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 15);
}

/** Cambia lo stato di una riga: restituisce { path, id, rec } da unire al file del mese. */
export async function setStatus(row, day, type, events, now) {
  const path = `events/${day.slice(0, 7)}.json`;
  const id = row.event || (await eventId(row.task, day));
  const old = (events || {})[id];
  // sempre più recente di ciò che c'è, anche se l'orologio del tablet è indietro
  const at = Math.max(now, (old?.c?.event_type || 0) + 1);
  // un record svuotato dall'app ("gone") o mai esistito si scrive per intero
  if (old && !parse(old.f.extra)?.gone) return { path, id, rec: { f: { event_type: type }, c: { event_type: at } } };
  const f = {
    event_type: type,
    // stesso ordine delle chiavi dell'app, che confronta questo testo
    extra: JSON.stringify({ min: row.minute ?? -1, sched: true, prio: false, shifted: false, fired: false, steps: [] }),
    occurrence_date: day, snooze_count: 0, task: row.task,
  };
  return { path, id, rec: { f, c: Object.fromEntries(Object.keys(f).map((k) => [k, Math.max(at, (old?.c?.[k] || 0) + 1)])) } };
}

const lit = (v) => JSON.stringify(v);

/** Come Rec.merge: vince l'ora più recente, campo per campo. */
export function merge(a, b) {
  if (!a) return b;
  const f = {}, c = {};
  for (const k of new Set([...Object.keys(a.f), ...Object.keys(b.f)])) {
    const x = a.c[k] || 0, y = b.c[k] || 0;
    const mine = !(k in b.f) ? true : !(k in a.f) ? false : x !== y ? x > y : lit(a.f[k]) >= lit(b.f[k]);
    f[k] = mine ? a.f[k] : b.f[k];
  }
  for (const k of new Set([...Object.keys(a.c), ...Object.keys(b.c)])) c[k] = Math.max(a.c[k] || 0, b.c[k] || 0);
  const d = !a.d ? b.d : !b.d ? a.d : Math.min(a.d, b.d);
  return d ? { f, c, d } : { f, c };
}

const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

/** Come RepoFiles.write: un record per riga, in ordine. */
export function serialize(recs) {
  const lines = Object.keys(recs).sort().map((id) => {
    const r = recs[id];
    return `${lit(id)}:{"f":${lit(sorted(r.f))},"c":${lit(sorted(r.c))}${r.d ? `,"d":${r.d}` : ""}}`;
  });
  return `{\n${lines.join(",\n")}\n}\n`;
}
