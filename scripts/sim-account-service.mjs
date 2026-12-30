// Checks the account service's asynchronous paths (src/account/service.ts) with in-memory storage, a fake save API,
// delayed responses and a second tab: conflict choices that fail or race, tab takeovers, failed replacements, the
// under-13 rule, and purchases arriving during a choice.
// Usage: npx tsx scripts/sim-account-service.mjs

class MemoryStorage {
  constructor() {
    this.map = new Map();
    this.failWrites = false;
  }
  get length() {
    return this.map.size;
  }
  key(i) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    if (this.failWrites) throw new DOMException("quota", "QuotaExceededError");
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();
let reloads = 0;
globalThis.location = { origin: "https://dev.swarmseasons.com", pathname: "/", search: "", hash: "", reload: () => (reloads += 1), assign() {} };
globalThis.history = { replaceState() {} };

const API = "https://api.example.test";
const CONFIG = { region: "us-east-1", userPoolId: "pool", clientId: "client", authDomain: "auth.example.test", apiUrl: API, providers: [] };
const server = { item: null, rev: 0, gets: 0, puts: [], offline: false, error: false, getGate: null, putGate: null, forceConflict: null };
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const view = () => (server.item ? { exists: true, save: server.item, rev: server.rev } : { exists: false, rev: server.rev });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  if (url.endsWith("/account-config.json")) return reply(200, CONFIG);
  if (server.offline) throw new TypeError("Failed to fetch");
  if (url.startsWith("https://cognito-idp.")) return reply(200, {});
  if (url === `${API}/save` && (!init.method || init.method === "GET")) {
    server.gets += 1;
    if (server.getGate) await server.getGate;
    return reply(200, view());
  }
  if (url === `${API}/save` && init.method === "PUT") {
    const body = JSON.parse(init.body);
    server.puts.push(body);
    if (server.putGate) await server.putGate;
    if (server.offline) throw new TypeError("Failed to fetch");
    if (server.error) return reply(500, { message: "Something went wrong" });
    if (server.forceConflict) {
      server.item = server.forceConflict;
      server.rev += 1;
      server.forceConflict = null;
      return reply(409, { conflict: true, current: view() });
    }
    if (body.baseRev !== server.rev) return reply(409, { conflict: true, current: view() });
    server.rev += 1;
    server.item = body.save;
    return reply(200, { rev: server.rev });
  }
  return reply(404, {});
};

const { SAVE_KEY } = await import("../src/data.ts");
const { newGame } = await import("../src/game.ts");
const { allowSaves, blockSaves, replaceSave, savesBlocked, writeSave } = await import("../src/save.ts");
const { Accounts } = await import("../src/account/service.ts");
const { metaFor, fingerprint } = await import("../src/account/sync.ts");
const { emptyLedger, grantTransaction } = await import("../src/monetization/ledger.ts");

let failures = 0;
let checks = 0;
function check(ok, label, detail) {
  checks += 1;
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail ?? "");
  }
}

const USER = "user-1";
const META_KEY = "swarm-season-sync";
const SESSION_KEY = "swarm-season-account";
const POCKET = "swarm_credits_pocket";
const POUCH = "swarm_credits_pouch";
const CRATE = "swarm_credits_crate";
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  for (let i = 0; i < 30; i++) await tick();
};
const gate = () => {
  let open;
  const promise = new Promise((r) => (open = r));
  return { promise, open };
};
let child = false;
const host = {
  savesBlocked: () => savesBlocked(),
  inWave: () => false,
  pause() {},
  setPurchasesUser() {},
  changed() {},
  childPlayer: () => child,
};
const slot = () => localStorage.getItem(SAVE_KEY);
const parsed = () => JSON.parse(slot());
const meta = () => JSON.parse(localStorage.getItem(META_KEY) ?? "null");
const purchase = (s, id, product) => grantTransaction(s, { transactionIdentifier: id, productIdentifier: product, purchaseDate: new Date().toISOString() });

function yard(wave, purchases = [], edit = () => {}) {
  const s = newGame();
  s.phase = "shed";
  s.wave = wave;
  s.stars = Array.from({ length: wave - 1 }, () => 3);
  s.credits = 5000;
  s.store = emptyLedger(0);
  for (const [id, product] of purchases) purchase(s, id, product);
  edit(s);
  return s;
}

/** Fresh storage and server, signed in, with this local and cloud yard. */
function seed({ local, cloud, cloudRev = 2, matched = null }) {
  localStorage.clear();
  sessionStorage.clear();
  Object.assign(server, { item: cloud ? JSON.stringify(cloud) : null, rev: cloud ? cloudRev : 0, gets: 0, puts: [], offline: false, error: false, getGate: null, putGate: null, forceConflict: null });
  if (local) localStorage.setItem(SAVE_KEY, JSON.stringify(local));
  localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: USER, email: "a@example.test", provider: "email", idToken: "id", accessToken: "a", refreshToken: "r", expiresAt: Date.now() + 3600_000 }));
  if (matched) localStorage.setItem(META_KEY, JSON.stringify(matched));
  allowSaves();
  reloads = 0;
}

/** A fresh page (or, with keepStorage, a reload of the last one). */
async function page({ keepStorage = false, ...setup } = {}) {
  if (!keepStorage) seed(setup);
  allowSaves();
  reloads = 0;
  const accounts = new Accounts(host);
  await accounts.init();
  await settle();
  return accounts;
}

// --- 1. A rejected cloud choice (409) is never recorded; the decision reruns against the newer save -----------
{
  const local = yard(12, [["l-1", POCKET]]);
  const cloud = yard(30, [["c-1", CRATE]]);
  const a = await page({ local, cloud });
  check(a.conflict?.cloud.rev === 2, "both have progress: the chooser opens", a.conflict);
  const before = slot();
  server.forceConflict = JSON.stringify(yard(31, [["c-1", CRATE]]));
  await a.resolve("cloud");
  await settle();
  check(reloads === 0 && slot() === before, "409: nothing on this device changes");
  check(meta() === null, "409: no match recorded for the unaccepted merge", meta());
  check(a.conflict?.cloud.rev === 3, "409: the chooser reopens against the newer revision", a.conflict?.cloud.rev);
  // Through a reload, the conflict comes back (still unresolved), with this device's purchase intact.
  const b = await page({ keepStorage: true });
  check(b.conflict?.cloud.rev === 3 && parsed().store.grantedTx.includes("l-1"), "after reload: still asks, local purchase still there");
  await b.resolve("cloud");
  await settle();
  const final = JSON.parse(server.item);
  check(final.store.grantedTx.includes("l-1") && final.store.boughtCredits === 14500 + 1200, "then choosing works: the 1,200 Pocket is kept", final.store.boughtCredits);
  check(reloads === 1 && slot() === server.item && meta()?.rev === server.rev, "the accepted save is installed and matched", { reloads, same: slot() === server.item, meta: meta()?.rev, rev: server.rev, fp: meta()?.fingerprint === fingerprint(parsed()) });
}

// --- 2. Offline or a server error keeps the choice pending ------------------------------------------------------
for (const mode of ["offline", "error"]) {
  const local = yard(12, [["l-1", POCKET]]);
  const cloud = yard(30, [["c-1", CRATE]]);
  const a = await page({ local, cloud });
  const before = slot();
  server[mode] = true;
  await a.resolve("cloud");
  await settle();
  check(a.conflict?.cloud.rev === 2 && !a.working, `${mode}: the conflict stays open`);
  check(reloads === 0 && slot() === before && meta() === null, `${mode}: nothing installed or matched`, meta());
  check(/wasn't saved|couldn't be saved/.test(a.note), `${mode}: the player is told the choice wasn't saved`, a.note);
  server[mode] = false;
  const b = await page({ keepStorage: true });
  check(b.conflict?.cloud.rev === 2 && slot() === before, `${mode}: after reload it asks again`);
}

// --- 3. Resolution is serialized; a purchase arriving during the request joins the accepted save ----------------
{
  const local = yard(12, [["l-1", POCKET]]);
  const cloud = yard(30, [["c-1", CRATE]]);
  const a = await page({ local, cloud });
  const hold = gate();
  server.putGate = hold.promise;
  const running = a.resolve("cloud");
  await tick();
  check(a.working, "the chooser is busy while the choice uploads");
  void a.resolve("local");
  await a.sync(true);
  check(server.puts.length === 1, "no second choice or sync runs meanwhile", server.puts.length);
  // RevenueCat's listener grants a Pouch on this device mid-request (the game persists it).
  const now = parsed();
  purchase(now, "late-1", POUCH);
  localStorage.setItem(SAVE_KEY, JSON.stringify(now));
  server.putGate = null;
  hold.open();
  await running;
  await settle();
  const accepted = JSON.parse(server.item);
  check(["l-1", "c-1", "late-1"].every((id) => accepted.store.grantedTx.includes(id)), "the late purchase reaches the server", accepted.store.grantedTx);
  check(accepted.store.boughtCredits === 14500 + 1200 + 6600 && accepted.credits === cloud.credits + 1200 + 6600, "with exactly its Credits", accepted.store.boughtCredits);
  check(slot() === server.item && reloads === 1 && meta()?.rev === server.rev, "and is installed on this device");
}

// --- 4. A tab that lost the save slot never writes it ------------------------------------------------------------
{
  // During GET: this device is unchanged since revision 2, the cloud has newer progress (a pull).
  const local = yard(15);
  seed({ local, cloud: yard(30), cloudRev: 3, matched: metaFor(USER, 2, local, 0) });
  const hold = gate();
  server.getGate = hold.promise;
  const a = new Accounts(host);
  const started = a.init();
  await settle();
  check(server.gets === 1, "the GET is in flight", server.gets);
  blockSaves();
  const metaBefore = localStorage.getItem(META_KEY);
  const before = slot();
  hold.open();
  await started;
  await settle();
  check(slot() === before && localStorage.getItem(META_KEY) === metaBefore && reloads === 0, "takeover during GET: save and match untouched", { reloads });
  check(a.status === "paused", "and this tab says sync is paused", a.status);
  allowSaves();
}
{
  const local = yard(12, [["l-1", POCKET]]);
  const cloud = yard(30, [["c-1", CRATE]]);
  const a = await page({ local, cloud });
  const hold = gate();
  server.putGate = hold.promise;
  const running = a.resolve("cloud");
  await tick();
  blockSaves();
  const before = slot();
  server.putGate = null;
  hold.open();
  await running;
  await settle();
  check(slot() === before && meta() === null && reloads === 0, "takeover during a choice: save and match untouched");
  const b = await page({ local, cloud });
  blockSaves();
  const beforeB = slot();
  await b.resolve("cloud");
  check(slot() === beforeB && server.puts.length === 0 && /Another tab/.test(b.note), "a chooser left open after a takeover can't proceed", b.note);
  allowSaves();
}
{
  blockSaves();
  localStorage.setItem(SAVE_KEY, "active-tab-save");
  check((await replaceSave("{}")) === false && slot() === "active-tab-save", "replaceSave refuses once saves are blocked");
  allowSaves();
}

// --- 5. Keeping this device's save still applies an ownership-only or cosmetic-only merge -----------------------
for (const [label, edit, test] of [
  ["Remove ads", (s) => ((s.store.removeAdsOwned = true), (s.store.adsRemoved = true)), (s) => s.store.removeAdsOwned === true],
  ["a cosmetic", (s) => s.store.cosmetics.push("gnome"), (s) => s.store.cosmetics.includes("gnome")],
]) {
  const local = yard(12);
  const cloud = yard(30, [], edit);
  const a = await page({ local, cloud });
  await a.resolve("local");
  await settle();
  check(test(JSON.parse(server.item)) && test(parsed()) && reloads === 1, `keeping local with only ${label} on the cloud: uploaded and applied here`);
  check(fingerprint(parsed()) === meta()?.fingerprint, `${label}: this device matches what the server accepted`);
}

// --- 6. A failed replacement doesn't block later saves ----------------------------------------------------------
{
  localStorage.clear();
  allowSaves();
  localStorage.failWrites = true;
  check((await replaceSave(JSON.stringify(yard(20)))) === false, "replaceSave reports a full storage");
  localStorage.failWrites = false;
  check(writeSave(yard(21)) === "saved" && parsed().wave === 21, "the next normal save works without a reload");
}
{
  // The same through a pull: control first, then with storage refusing the write.
  const local = yard(15);
  const setup = { local, cloud: yard(30), cloudRev: 3, matched: metaFor(USER, 2, local, 0) };
  await page(setup);
  check(reloads === 1 && parsed().wave === 30 && meta()?.rev === 3, "control: a pull installs the newer save and matches it");
  seed(setup);
  const a = new Accounts(host);
  await a.init();
  localStorage.failWrites = true;
  await a.sync(true);
  await settle();
  localStorage.failWrites = false;
  check(reloads === 0 && a.status === "error", "a pull that storage refuses reports an error", a.status);
  check(writeSave(yard(16)) === "saved", "and saving keeps working afterwards");
}

// --- 7. Under 13: no sign-in, and a saved session isn't used ----------------------------------------------------
{
  child = true;
  const a = await page({ local: yard(12), cloud: yard(30) });
  check(!a.signedIn && localStorage.getItem(SESSION_KEY) === null, "a returning session on an under-13 device is ended");
  check(server.gets === 0, "and nothing is fetched from the save API");
  let refused = false;
  await a.signIn("kid@example.test", "secret123").catch(() => (refused = true));
  check(refused && !a.signedIn, "sign-in is refused for an under-13 answer");
  child = false;
  const b = await page({ local: yard(12), cloud: yard(30) });
  check(b.signedIn, "control: the same session works for a 13+ answer");
  child = true;
  b.ageChanged();
  check(!b.signedIn && localStorage.getItem(SESSION_KEY) === null, "changing the answer to under 13 signs out");
  child = false;
}

// --- 8. A choice that can't merge older purchases exactly stays unavailable ------------------------------------
{
  const local = yard(12, [], (s) => ((s.store.grantedTx = ["old-1", "old-2"]), (s.store.boughtCredits = 7800)));
  const cloud = yard(30, [], (s) => ((s.store.grantedTx = ["old-1"]), (s.store.boughtCredits = 1200)));
  const a = await page({ local, cloud });
  check(!a.canChoose("cloud") && a.canChoose("local"), "keeping the cloud yard would lose an older purchase: unavailable", { cloud: a.canChoose("cloud"), local: a.canChoose("local") });
  const before = slot();
  await a.resolve("cloud");
  check(server.puts.length === 0 && slot() === before && a.conflict, "trying it anyway changes nothing and keeps the conflict open", a.note);
}

if (failures) {
  console.error(`${failures} of ${checks} account service checks failed`);
  process.exit(1);
}
console.log(`account service: all ${checks} checks passed`);
