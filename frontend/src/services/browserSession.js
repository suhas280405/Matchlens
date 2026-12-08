const STORAGE_KEY = 'matchlens-demo-session';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let pageIdentity;

// Anonymous demo identity, not an account or authentication credential.
export function createSessionIdentity(storage, randomUUID) {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (saved && UUID_PATTERN.test(saved)) return saved;
  } catch { /* Storage can be disabled; retain an identity for this page. */ }
  const identity = randomUUID();
  try { storage?.setItem(STORAGE_KEY, identity); } catch { /* Page fallback. */ }
  return identity;
}

export function getBrowserSessionId() {
  if (!pageIdentity) {
    let storage;
    try { storage = window.localStorage; } catch { /* Restricted storage. */ }
    pageIdentity = createSessionIdentity(storage, () => globalThis.crypto.randomUUID());
  }
  return pageIdentity;
}
