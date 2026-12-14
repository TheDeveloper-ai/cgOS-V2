(function (global) {
  const DB_NAME = 'cgos_camera_roll_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'media';
  const channel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('cgos_camera_roll_sync')
    : null;

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open Camera Roll database'));
    });
    return dbPromise;
  }

  function notifyChange(action, id) {
    if (channel) {
      channel.postMessage({ action, id, ts: Date.now() });
    }
  }

  async function saveMedia(item) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(item);
      tx.oncomplete = () => {
        notifyChange('added', item.id);
        resolve(item);
      };
      tx.onerror = () => reject(tx.error || new Error('Failed to save media'));
    });
  }

  async function getAllMedia() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error || new Error('Failed to read Camera Roll'));
    });
  }

  async function deleteMedia(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        notifyChange('deleted', id);
        resolve();
      };
      tx.onerror = () => reject(tx.error || new Error('Failed to delete media'));
    });
  }

  async function clearAllMedia() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        notifyChange('cleared', null);
        resolve();
      };
      tx.onerror = () => reject(tx.error || new Error('Failed to clear Camera Roll'));
    });
  }

  function subscribe(callback) {
    if (!channel) return () => {};
    const handler = (ev) => callback(ev.data);
    channel.addEventListener('message', handler);
    return () => channel.removeEventListener('message', handler);
  }

  global.CameraRollDB = {
    saveMedia,
    getAllMedia,
    deleteMedia,
    clearAllMedia,
    subscribe
  };
})(window);
