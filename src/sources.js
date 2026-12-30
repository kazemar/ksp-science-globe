// D'où vient la sauvegarde : fichier choisi, fichier suivi en direct, ou serveur local (Docker).

/** La bêta (/beta/) partage l'adresse du site principal : ses données sont rangées à part pour ne pas abîmer les autres. */
export const CHANNEL = location.pathname.includes('/beta/') ? '-beta' : '';

const embedded = window.self !== window.top;
export const canWatch = 'showOpenFilePicker' in window && !embedded;

/** Petit stockage du descripteur de fichier : seul IndexedDB sait conserver un FileSystemFileHandle. */
function db(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(`ksp-globe${CHANNEL}`, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode);
      const request = action(tx.objectStore('kv'));
      tx.oncomplete = () => { resolve(request.result); open.result.close(); };
      tx.onerror = () => { reject(tx.error); open.result.close(); };
    };
  });
}
export const rememberHandle = (h) => db('readwrite', (s) => s.put(h, 'save')).catch(() => {});
export const forgetHandle = () => db('readwrite', (s) => s.delete('save')).catch(() => {});
export const recallHandle = () => (canWatch ? db('readonly', (s) => s.get('save')).catch(() => null) : Promise.resolve(null));

export async function pickHandle() {
  const [handle] = await window.showOpenFilePicker({ id: 'ksp-save' });
  return handle;
}

let timer = 0;
export function stopWatching() { clearInterval(timer); }

/** Relit le fichier dès que KSP l'enregistre. */
export async function watch(handle, onText, onError) {
  stopWatching();
  let last = 0;
  let busy = false;
  const check = async () => {
    if (busy) return;
    busy = true;
    try {
      const file = await handle.getFile();
      if (file.lastModified !== last) {
        await onText(await file.text(), file);
        last = file.lastModified;
      }
    } catch (e) { onError(e); } finally { busy = false; }
  };
  timer = setInterval(check, 3000);
  await check();
}

/** Serveur local : la balise est ajoutée par server/server.mjs, absente en hébergement statique. */
export const hasServer = !!document.querySelector('meta[name=ksp-server]');
export function followServer(onSaves) {
  const events = new EventSource('api/events');
  events.onmessage = (e) => onSaves(JSON.parse(e.data));
}
export async function serverSave(name) {
  const r = await fetch(`api/saves/${encodeURIComponent(name)}`);
  if (!r.ok) throw Object.assign(new Error(`Lecture de « ${name} » impossible (${r.status}).`), { key: 'errRead', params: { name, status: String(r.status) } });
  return r.text();
}
