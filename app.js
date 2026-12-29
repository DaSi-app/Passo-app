import { dayView, hhmm, pickNow, setStatus, ymd } from "./logic.js?v=3";
import { AccessError, ownerOf, Repo } from "./github.js?v=3";

const $ = (id) => document.getElementById(id);
const POLL = 60_000;
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("passo." + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem("passo." + k, JSON.stringify(v)),
};

let repo = null;
let pending = store.get("pending", []);
let lastOk = 0;
let problem = null;
let busy = false;
let undo = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// ---------- collegamento ----------

function start() {
  const conf = store.get("conf", null);
  $("setup").hidden = !!conf; $("board").hidden = !conf;
  if (!conf) return;
  repo = new Repo(conf.repo, conf.token);
  sync();
  keepAwake();
}

$("setup-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  let name = $("repo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, "");
  const token = $("token").value.trim();
  const msg = $("setup-msg");
  if (!token.startsWith("github_pat_")) { msg.textContent = "Questo non sembra il token giusto: inizia con github_pat_. Copialo di nuovo dal passo 3."; return; }
  if (name && !/^[\w.-]+\/[\w.-]+$/.test(name)) { msg.textContent = "Scrivi il repo come utente/passo-dati."; return; }
  $("connect").disabled = true; msg.textContent = "Controllo…";
  try {
    if (!name) name = `${await ownerOf(token)}/passo-dati`;
    await new Repo(name, token).check();
    store.set("conf", { repo: name, token });
    $("token").value = ""; msg.textContent = "";
    start();
  } catch (e) {
    msg.textContent = e instanceof AccessError ? e.message : "GitHub non risponde: controlla la rete e riprova.";
  } finally { $("connect").disabled = false; }
});

$("paste").addEventListener("click", async () => {
  try { $("token").value = (await navigator.clipboard.readText()).trim(); $("setup-msg").textContent = ""; }
  catch { $("setup-msg").textContent = "Il browser non lo permette: tieni premuto sul campo e scegli Incolla."; }
});

$("menu").addEventListener("click", () => $("settings").showModal());
$("reload").addEventListener("click", () => location.reload());
$("full").addEventListener("click", () => { document.documentElement.requestFullscreen?.().catch(() => {}); $("settings").close(); keepAwake(); });
$("unlink").addEventListener("click", () => {
  for (const k of ["conf", "pending"]) localStorage.removeItem("passo." + k);
  location.reload();
});

// ---------- dati ----------

async function sync() {
  if (!repo || busy) return;
  busy = true;
  try {
    await repo.pull();
    while (pending.length) {
      const path = pending[0].path;
      const ops = pending.filter((o) => o.path === path);
      await repo.write(path, ops);
      pending = pending.filter((o) => !ops.includes(o));
      store.set("pending", pending);
    }
    lastOk = Date.now(); problem = null;
  } catch (e) {
    console.log("sync", e.name, e.message);
    problem = e instanceof AccessError ? e.message : "Senza rete: riprovo da solo";
  } finally { busy = false; }
  render();
}

async function mark(row, type) {
  const day = ymd(new Date());
  const before = row.status === "done" ? "done" : row.status === "started" ? "started" : "";
  const op = await setStatus(row, day, type, repo.data(pending).task_events, Date.now());
  pending.push(op);
  store.set("pending", pending);
  clearTimeout(undo?.timer);
  undo = type === "done" ? { row: { ...row, event: op.id }, type: before, timer: setTimeout(() => { undo = null; render(); }, 8000) } : null;
  render();
  sync();
}

// ---------- schermo ----------

function meta(r) {
  const parts = [];
  if (r.minute !== null) parts.push(hhmm(r.minute));
  if (r.steps.length) parts.push(`${r.steps.filter((s) => r.doneSteps.includes(s.id)).length}/${r.steps.length} passi`);
  if (r.flex) parts.push(`${r.flex.done}/${r.flex.goal} ${r.flex.period}`);
  return parts.join(" · ");
}

function item(r) {
  const b = el("button", "item" + (r.status === "done" ? " done" : ""));
  b.style.setProperty("--g", /^#[0-9a-f]{6}$/i.test(r.group?.color || "") ? r.group.color : "#949BA4");
  b.setAttribute("aria-pressed", r.status === "done");
  b.append(el("span", "check", r.status === "done" ? "✓" : ""));
  const t = el("span", "text");
  t.append(el("span", "title", r.title));
  const m = meta(r);
  if (m) t.append(el("span", "meta", m));
  b.append(t);
  b.addEventListener("click", () => mark(r, r.status === "done" ? "" : "done"));
  return b;
}

let shown = "";
function render() {
  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  $("clock").textContent = hhmm(minute);
  document.body.classList.toggle("night", minute >= 22 * 60 + 30 || minute < 6 * 60);
  if (!repo) return;
  const view = dayView(ymd(now), repo.data(pending));
  const s = view.shift;
  $("date").textContent = now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  $("shift").textContent = s.start === null ? s.label : `${s.label} ${hhmm(s.start)}–${hhmm(s.end)}`;
  const st = $("status");
  st.textContent = problem || (pending.length ? "Invio…" : lastOk ? `Aggiornato alle ${hhmm(new Date(lastOk).getHours() * 60 + new Date(lastOk).getMinutes())}` : "Carico…");
  st.classList.toggle("warn", !!problem);
  $("undo").hidden = !undo;
  if (undo) $("undo-text").textContent = `Fatto: ${undo.row.title}`;

  const cur = pickNow(view.rows, minute);
  // ridisegno solo se cambia qualcosa, così un tocco non cade su un elemento appena sostituito
  const key = JSON.stringify([view, cur?.task, !!lastOk]);
  if (key === shown) return;
  shown = key;
  const done = view.rows.filter((r) => r.status === "done");
  $("bar").style.width = view.rows.length ? `${(done.length / view.rows.length) * 100}%` : "0";
  $("count").textContent = view.rows.length ? `${done.length} di ${view.rows.length} fatte` : "";

  const hero = $("now");
  hero.replaceChildren();
  if (cur) {
    hero.append(el("p", "label", cur.status === "started" ? "In corso" : cur.minute !== null && cur.minute > minute ? "Prossima" : "Adesso"));
    hero.append(el("h1", "", cur.title));
    const m = [cur.group?.name, meta(cur)].filter(Boolean).join(" · ");
    if (m) hero.append(el("p", "meta", m));
    const next = cur.steps.find((x) => !cur.doneSteps.includes(x.id));
    if (next) hero.append(el("p", "step", `Primo passo: ${next.title}`));
    const b = el("button", "big", "Fatto");
    b.addEventListener("click", () => mark(cur, "done"));
    hero.append(b);
  } else {
    hero.append(el("h1", "", !lastOk ? "Carico le attività…" : view.rows.length ? "Tutto fatto per oggi" : "Niente in programma oggi"));
  }

  const list = $("list");
  list.replaceChildren();
  const rest = view.rows.filter((r) => r.status !== "done" && r !== cur);
  const names = new Map();
  for (const r of rest) { const k = r.group?.id || ""; names.set(k, [...(names.get(k) || []), r]); }
  const order = [...names.values()].sort((a, b) => (a[0].group?.order ?? 999) - (b[0].group?.order ?? 999));
  for (const rows of order) {
    const sec = el("section");
    sec.append(el("h2", "", rows[0].group?.name || "Altro"), ...rows.map(item));
    list.append(sec);
  }
  if (done.length) {
    const sec = el("section", "finished");
    sec.append(el("h2", "", "Fatte"), ...done.map(item));
    list.append(sec);
  }
}

$("undo-btn").addEventListener("click", () => {
  if (!undo) return;
  const u = undo;
  clearTimeout(u.timer); undo = null;
  mark(u.row, u.type);
});

// ---------- schermo acceso ----------

let lock = null;
async function keepAwake() {
  if (!("wakeLock" in navigator) || document.visibilityState !== "visible" || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock.request("screen"); } catch (e) { console.log("wakeLock", e.name); }
}

document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && repo) { keepAwake(); sync(); } });
window.addEventListener("online", sync);
setInterval(() => { render(); keepAwake(); }, 10_000);
setInterval(sync, POLL);
// di notte ricarica la pagina, così il tablet prende da solo le versioni nuove
setInterval(() => { const d = new Date(); if (d.getHours() === 4 && d.getMinutes() < 5 && performance.now() > 3_600_000 && navigator.onLine && !pending.length) location.reload(); }, 240_000);
navigator.serviceWorker?.register("sw.js").catch(() => {});
render();
start();
