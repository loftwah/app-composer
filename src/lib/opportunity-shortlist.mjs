const legacyKey = 'composer-opportunities-shortlist-v1';
const itemPrefix = 'composer-opportunities-shortlist-v2:';

export function isShortlistStorageKey(key) {
  return key === null || key === legacyKey || key.startsWith(itemPrefix);
}

function readLegacy(raw) {
  try {
    const ids = JSON.parse(raw ?? '[]');
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

export function createOpportunityShortlist(getStorage) {
  const temporary = new Map();
  let saved = new Set();
  let available = true;

  const snapshot = () => ({ saved, temporary: !available || temporary.size > 0 });

  return {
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
