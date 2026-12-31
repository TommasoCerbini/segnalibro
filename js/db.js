// Archivio locale: un solo documento in IndexedDB.
// Il nome non cambia mai: gli aggiornamenti dell'app ritrovano gli stessi dati.
const DB = 'segnalibro', STORE = 'kv';
let opening;

function open() {
  opening ??= new Promise((ok, ko) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => {
      r.result.onclose = () => { opening = null; }; // iOS può chiudere la connessione in background
      r.result.onversionchange = () => { r.result.close(); opening = null; };
      ok(r.result);
    };
    r.onerror = () => { opening = null; ko(r.error); };
  });
  return opening;
}

async function run(mode, fn, retry = true) {
  try {
    const db = await open();
    return await new Promise((ok, ko) => {
      const tx = db.transaction(STORE, mode);
      const r = fn(tx.objectStore(STORE));
      tx.oncomplete = () => ok(r.result);
      tx.onabort = tx.onerror = () => ko(tx.error);
    });
  } catch (e) {
    if (!retry) throw e;
    opening = null;
    return run(mode, fn, false);
  }
}

export const load = key => run('readonly', s => s.get(key));

let queue = Promise.resolve();
/** Le scritture vanno in fila, così l'ultima vince sempre. */
export function save(key, value) {
  const job = queue.then(() => run('readwrite', s => s.put(value, key)));
  queue = job.catch(() => {});
  return job;
}

export async function persist() {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return !!(await navigator.storage?.persist?.());
  } catch { return false; }
}
