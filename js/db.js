// IndexedDB persistence layer for Nasir's Day (tasks, logs, settings)

const DB_NAME = 'nasirs_day_db';
const DB_VERSION = 1;
const STORE_TASKS = 'tasks';
const STORE_LOGS = 'logs';
const STORE_SETTINGS = 'settings';

export const DEFAULT_SETTINGS = {
  key: 'app',
  hijriOffset: 0,
  lastSeenDate: '',
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_TASKS)) {
        db.createObjectStore(STORE_TASKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const logStore = db.createObjectStore(STORE_LOGS, { keyPath: 'key' });
        logStore.createIndex('taskId', 'taskId', { unique: false });
        logStore.createIndex('periodKey', 'periodKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllTasks() {
  const db = await openDB();
  const tx = db.transaction(STORE_TASKS, 'readonly');
  return reqPromise(tx.objectStore(STORE_TASKS).getAll());
}

export async function putTask(task) {
  const db = await openDB();
  const tx = db.transaction(STORE_TASKS, 'readwrite');
  tx.objectStore(STORE_TASKS).put(task);
  await txPromise(tx);
  return task;
}

export async function deleteTaskHard(taskId) {
  const db = await openDB();
  const tx = db.transaction(STORE_TASKS, 'readwrite');
  tx.objectStore(STORE_TASKS).delete(taskId);
  await txPromise(tx);
}

export async function getAllLogs() {
  const db = await openDB();
  const tx = db.transaction(STORE_LOGS, 'readonly');
  return reqPromise(tx.objectStore(STORE_LOGS).getAll());
}

export async function putLog(log) {
  const db = await openDB();
  const tx = db.transaction(STORE_LOGS, 'readwrite');
  tx.objectStore(STORE_LOGS).put(log);
  await txPromise(tx);
  return log;
}

export async function getSettings() {
  const db = await openDB();
  const tx = db.transaction(STORE_SETTINGS, 'readonly');
  const saved = await reqPromise(tx.objectStore(STORE_SETTINGS).get('app'));
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial, key: 'app' };
  const db = await openDB();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  tx.objectStore(STORE_SETTINGS).put(next);
  await txPromise(tx);
  return next;
}

export async function exportAllData() {
  const [tasks, logs, settings] = await Promise.all([
    getAllTasks(),
    getAllLogs(),
    getSettings(),
  ]);
  return {
    app: "Nasir's Day",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    tasks,
    logs,
  };
}

export async function importAllData(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('অবৈধ ব্যাকআপ ফাইল');
  }
  if (!Array.isArray(payload.tasks) || !Array.isArray(payload.logs)) {
    throw new Error('ব্যাকআপ ফাইলে কাজের তথ্য পাওয়া যায়নি');
  }

  const db = await openDB();
  const tx = db.transaction([STORE_TASKS, STORE_LOGS, STORE_SETTINGS], 'readwrite');
  const taskStore = tx.objectStore(STORE_TASKS);
  const logStore = tx.objectStore(STORE_LOGS);
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  taskStore.clear();
  logStore.clear();

  for (const task of payload.tasks) {
    if (task && task.id) taskStore.put(task);
  }
  for (const log of payload.logs) {
    if (log && log.key) logStore.put(log);
  }

  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    ...(payload.settings && typeof payload.settings === 'object' ? payload.settings : {}),
    key: 'app',
  };
  settingsStore.put(mergedSettings);

  await txPromise(tx);
}

export async function requestPersistentStorage() {
  if (!navigator.storage || !navigator.storage.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: Boolean(granted) };
  } catch {
    return { supported: true, persisted: false };
  }
}

export async function getStorageStatus() {
  if (!navigator.storage) {
    return { supported: false, persisted: false, usage: 0, quota: 0 };
  }
  let persisted = false;
  let usage = 0;
  let quota = 0;
  try {
    if (navigator.storage.persisted) persisted = await navigator.storage.persisted();
    if (navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      usage = est.usage || 0;
      quota = est.quota || 0;
    }
  } catch {
    // ignore
  }
  return { supported: Boolean(navigator.storage.persist), persisted, usage, quota };
}
