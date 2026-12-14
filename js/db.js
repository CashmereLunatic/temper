/* Temper — data storage.
   Everything is saved in IndexedDB, a small database built into the browser on the phone.
   Nothing ever leaves the device. */

// The five moods are fixed.
const MOODS = [
  { id: 'unmotivated',     name: 'Unmotivated' },
  { id: 'tempted',         name: 'Tempted' },
  { id: 'sad',             name: 'Sad' },
  { id: 'overwhelmed',     name: 'Overwhelmed' },
  { id: 'procrastinating', name: 'Procrastinating' },
];

// Areas start with these three. They can be edited in Settings (Stage 3).
// Each area has an id that never changes, so renaming an area keeps its reminders and Why.
const DEFAULT_AREAS = [
  { id: 'fitness', name: 'Fitness',
    actions: ['Put gym clothes on', 'Do 10 push-ups', 'Take a 10-minute walk'] },
  { id: 'faith', name: 'Faith',
    actions: ['Pray now', 'Read one page of scripture', 'Sit in silence for 2 minutes'] },
  { id: 'mental', name: 'Mental health',
    actions: ['Step outside for 5 minutes', "Write 3 lines about what's weighing on me", 'Message someone I trust'] },
];

/* ---------- Low-level database access ---------- */
const DB = (() => {
  const NAME = 'temper';
  const VERSION = 1;
  let opening = null;

  function open() {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const req = indexedDB.open(NAME, VERSION);
        // Runs only the first time (or when VERSION goes up): creates the "tables".
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('reminders', { keyPath: 'id' });
          db.createObjectStore('whys', { keyPath: 'areaId' });
          db.createObjectStore('settings', { keyPath: 'key' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return opening;
  }

  // Runs one request against one store and waits until it is safely written.
  async function run(storeName, mode, makeRequest) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const req = makeRequest(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    getAll: (store)        => run(store, 'readonly',  s => s.getAll()),
    get:    (store, key)   => run(store, 'readonly',  s => s.get(key)),
    put:    (store, value) => run(store, 'readwrite', s => s.put(value)),
    remove: (store, key)   => run(store, 'readwrite', s => s.delete(key)),
  };
})();

/* ---------- Settings (simple key → value pairs) ---------- */
const Settings = {
  async get(key, fallback) {
    const row = await DB.get('settings', key);
    return row ? row.value : fallback;
  },
  set(key, value) {
    return DB.put('settings', { key, value });
  },
};

function getAreas() {
  return Settings.get('areas', DEFAULT_AREAS);
}

/* ---------- Reminders ---------- */
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

const Reminders = {
  all:    ()  => DB.getAll('reminders'),
  get:    (id) => DB.get('reminders', id),
  save:   (r)  => DB.put('reminders', r),
  remove: (id) => DB.remove('reminders', id),

  // Builds a complete new reminder from the fields the form gives us.
  create({ type, text, image, source, areas, moods }) {
    return {
      id: makeId(),
      type,                    // 'quote' | 'my-words' | 'image'
      text: text || '',
      image: image || null,    // a compressed JPEG (Blob) or nothing
      source: source || '',
      areas: areas || [],      // area ids
      moods: moods || [],      // mood ids
      helpfulCount: 0,
      lastShownAt: null,
      createdAt: Date.now(),
    };
  },
};

/* ---------- Whys (one per area; used from Stage 3) ---------- */
const Whys = {
  all: ()       => DB.getAll('whys'),
  get: (areaId) => DB.get('whys', areaId),
  save: (areaId, text) => DB.put('whys', { areaId, text, updatedAt: Date.now() }),
};

// Ask the browser not to clear our data when the phone is low on space.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
