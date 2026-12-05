let opening;

function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('ritmo-phone-v1', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('state');
      request.result.createObjectStore('operations', { keyPath: 'id' }).createIndex('userId', 'userId');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

async function transaction(store, mode, action) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('No se pudo guardar en este teléfono.'));
  });
}

export const phoneStore = {
  get: key => transaction('state', 'readonly', store => store.get(key)),
  put: (key, value) => transaction('state', 'readwrite', store => store.put(value, key)),
  remove: key => transaction('state', 'readwrite', store => store.delete(key)),
  pending: userId => transaction('operations', 'readonly', store => store.index('userId').getAll(userId)),
  saveOperation: operation => transaction('operations', 'readwrite', store => store.put(operation)),
  removeOperation: id => transaction('operations', 'readwrite', store => store.delete(id))
};

export function rememberedScreen(userId, value) {
  const key = `ritmo.screen.v1.${userId}`;
  try {
    if (value === null) localStorage.removeItem(key);
    else if (value !== undefined) localStorage.setItem(key, JSON.stringify(value));
    else return JSON.parse(localStorage.getItem(key));
  } catch { /* The diary reports persistent storage failures separately. */ }
}
