/**
 * Safe Browser Storage Utility
 * Provides safe access to window.sessionStorage and window.localStorage.
 * Falls back to an in-memory dictionary if browser security policies,
 * sandboxed iframes, or incognito settings block access to Web Storage.
 */

const memoryStore = {};

const createSafeStorage = (type) => {
  const getStorage = () => {
    try {
      if (typeof window !== 'undefined' && window[type]) {
        const testKey = '__ghostping_storage_test__';
        window[type].setItem(testKey, '1');
        window[type].removeItem(testKey);
        return window[type];
      }
    } catch (e) {
      // Storage access blocked by browser privacy policy or iframe sandbox
    }
    return null;
  };

  return {
    getItem(key) {
      try {
        const storage = getStorage();
        if (storage) return storage.getItem(key);
      } catch (e) {
        console.warn(`[SafeStorage] SecurityError reading ${key} from ${type}:`, e);
      }
      return memoryStore[key] !== undefined ? memoryStore[key] : null;
    },
    setItem(key, value) {
      const strVal = String(value);
      memoryStore[key] = strVal;
      try {
        const storage = getStorage();
        if (storage) storage.setItem(key, strVal);
      } catch (e) {
        console.warn(`[SafeStorage] SecurityError setting ${key} in ${type}:`, e);
      }
    },
    removeItem(key) {
      delete memoryStore[key];
      try {
        const storage = getStorage();
        if (storage) storage.removeItem(key);
      } catch (e) {
        console.warn(`[SafeStorage] SecurityError removing ${key} from ${type}:`, e);
      }
    },
    clear() {
      Object.keys(memoryStore).forEach((k) => delete memoryStore[k]);
      try {
        const storage = getStorage();
        if (storage) storage.clear();
      } catch (e) {
        console.warn(`[SafeStorage] SecurityError clearing ${type}:`, e);
      }
    }
  };
};

export const safeSessionStorage = createSafeStorage('sessionStorage');
export const safeLocalStorage = createSafeStorage('localStorage');
