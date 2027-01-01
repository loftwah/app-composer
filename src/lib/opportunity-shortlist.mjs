const legacyKey = 'composer-opportunities-shortlist-v1';
const itemPrefix = 'composer-opportunities-shortlist-v2:';

/** @param {string | null} key */
export function isShortlistStorageKey(key) {
  return key === null || key === legacyKey || key.startsWith(itemPrefix);
}

/** @param {string | null} raw @returns {Set<unknown>} */
function readLegacy(raw) {
  try {
    const ids = JSON.parse(raw ?? '[]');
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

/** @param {() => Pick<Storage, 'getItem' | 'setItem'>} getStorage */
export function createOpportunityShortlist(getStorage) {
  /** @type {Map<string, boolean>} */
  const temporary = new Map();
  /** @type {Set<string>} */
  let saved = new Set();
  let available = true;

  const snapshot = () => ({ saved, temporary: !available || temporary.size > 0 });

  return {
    /** @param {Iterable<string>} ids */
    read(ids) {
      try {
        const storage = getStorage();
        const legacy = readLegacy(storage.getItem(legacyKey));
        saved = new Set([...ids].filter(id => {
          const stored = storage.getItem(itemPrefix + id);
          return temporary.get(id) ?? (stored === '1' || (stored !== '0' && legacy.has(id)));
        }));
        available = true;
      } catch {
        available = false;
      }
      return snapshot();
    },
    /** @param {string} id @param {boolean} selected */
    set(id, selected) {
      // Write the state the person chose. Concurrent edits to other items
      // never share a storage key, and repeating a choice is idempotent.
      try {
        getStorage().setItem(itemPrefix + id, selected ? '1' : '0');
        temporary.delete(id);
      } catch {
        temporary.set(id, selected);
      }
      saved = new Set(saved);
      if (selected) saved.add(id);
      else saved.delete(id);
      return snapshot();
    },
  };
}
