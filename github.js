import { merge, serialize, SCHEMA } from "./logic.js?v=4";

const API = "https://api.github.com";
// l'umore non serve al monitor: non lo scarico nemmeno
const WANTED = /^(tasks|groups|task_steps|shift_templates|shift_overrides|meta)\.json$|^events\/[^/]+\.json$/;

export class AccessError extends Error {}

/** Nome dell'account che ha creato il token. */
export async function ownerOf(token) {
  const r = await fetch(`${API}/user`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
  });
  if (r.status === 401) throw new AccessError("Il token non è valido o è scaduto: ripeti dal passo 1.");
  if (!r.ok) throw new Error(`GitHub ha risposto ${r.status}`);
  return (await r.json()).login;
}

export class Repo {
  constructor(name, token) { this.name = name; this.token = token; this.etag = null; this.files = new Map(); }

  async call(method, path, { body, raw, etag } = {}) {
    const headers = { Authorization: `Bearer ${this.token}`, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" };
    if (body) headers["Content-Type"] = "application/json";
    if (etag) headers["If-None-Match"] = etag;
    const r = await fetch(`${API}/repos/${this.name}${path}`, {
      method, headers, body: body && JSON.stringify(body), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
    });
    if (r.status === 401) throw new AccessError("Il token non è valido o è scaduto.");
    if (r.status === 429 || (r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0")) throw new Error("Limite di richieste di GitHub");
    if (r.status === 403) throw new AccessError("Il token non ha i permessi necessari.");
    return r;
  }

  /** Da fare una volta, quando si collega il monitor. */
  async check() {
    const r = await this.call("GET", "");
    if (r.status === 404) throw new AccessError(`Il token non apre ${this.name}. Ripeti dal passo 1 con l'account usato nell'app e, al passo 2, scegli passo-dati.`);
    if (!r.ok) throw new Error(`GitHub ha risposto ${r.status}`);
    const j = await r.json();
    if (!j.private) throw new AccessError("Questo repo è pubblico: rendilo privato prima di collegarlo.");
  }

  /** true = qualcosa è cambiato. Senza novità GitHub risponde 304 e non consuma il limite di richieste. */
  async pull() {
    const r = await this.call("GET", "/git/trees/HEAD?recursive=1", { etag: this.etag });
    if (r.status === 304) return false;
    if (r.status === 409 || r.status === 404) {
      // repo ancora vuoto, oppure tolto dal token
      await this.check();
      this.files.clear();
      return true;
    }
    if (!r.ok) throw new Error(`GitHub ha risposto ${r.status}`);
    const etag = r.headers.get("etag");
    const tree = (await r.json()).tree.filter((t) => t.type === "blob" && WANTED.test(t.path));
    const fresh = tree.filter((t) => this.files.get(t.path)?.sha !== t.sha);
    const got = await Promise.all(fresh.map(async (t) => {
      const b = await this.call("GET", `/git/blobs/${t.sha}`, { raw: true });
      if (!b.ok) throw new Error(`GitHub ha risposto ${b.status}`);
      return [t.path, { sha: t.sha, recs: await b.json() }];
    }));
    for (const [p, f] of got) this.files.set(p, f);
    const paths = new Set(tree.map((t) => t.path));
    for (const p of [...this.files.keys()]) if (!paths.has(p)) this.files.delete(p);
    if ((this.files.get("meta.json")?.recs.schema || SCHEMA) > SCHEMA) throw new AccessError("I dati sono di una versione più nuova: ricarica la pagina.");
    this.etag = etag;
    return fresh.length > 0;
  }

  /** Dati letti più le modifiche non ancora inviate. */
  data(pending) {
    const out = { task_events: {} };
    for (const [p, { recs }] of this.files) {
      if (p.startsWith("events/")) Object.assign(out.task_events, recs); else out[p.slice(0, -5)] = recs;
    }
    for (const op of pending) out.task_events[op.id] = merge(out.task_events[op.id], op.rec);
    return out;
  }

  /** Unisce [ops] (tutte dello stesso file) e scrive. Se intanto ha scritto un altro dispositivo, rilegge e riprova. */
  async write(path, ops) {
    for (let i = 0; i < 4; i++) {
      const cur = this.files.get(path);
      const recs = { ...(cur?.recs || {}) };
      for (const op of ops) recs[op.id] = merge(recs[op.id], op.rec);
      const bytes = new TextEncoder().encode(serialize(recs));
      let bin = "";
      for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
      const r = await this.call("PUT", `/contents/${path}`, { body: { message: "Monitor", content: btoa(bin), sha: cur?.sha } });
      if (r.ok) { this.files.set(path, { sha: (await r.json()).content.sha, recs }); this.etag = null; return; }
      if (r.status !== 409 && r.status !== 422) throw r.status === 404 ? new AccessError("Il token non può scrivere nel repo.") : new Error(`GitHub ha risposto ${r.status}`);
      this.etag = null;
      await this.pull();
    }
    throw new Error("Repo occupato");
  }
}
