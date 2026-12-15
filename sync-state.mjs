export const KEYS = ['liveos.life.v1', 'liveos.ledger.v1'];

const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (typeof a !== 'object') return false;
  if (isPlain(a) !== isPlain(b)) return false;
  const ak = Object.keys(a), bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  for (const k of ak) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqual(a[k], b[k])) return false;
  }
  return true;
}

export function readProfile(storage) {
  const out = {};
  for (const key of KEYS) {
    let raw;
    try { raw = storage.getItem(key); } catch (e) { throw new Error(`read failed for ${key}: ${e.message}`); }
    if (raw === null || raw === undefined) { out[key] = null; continue; }
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { throw new Error(`invalid JSON for ${key}: ${e.message}`); }
    if (parsed === null) { out[key] = null; continue; }
    if (!isPlain(parsed)) throw new Error(`invalid shape for ${key}: expected object`);
    out[key] = parsed;
  }
  return out;
}

function validateShape(data, label) {
  if (!isPlain(data)) throw new Error(`${label}: expected object`);
  if (Object.keys(data).length !== KEYS.length || !KEYS.every(key => Object.hasOwn(data, key))) {
    throw new Error(`${label}: invalid profile keys`);
  }
  for (const key of KEYS) {
    const v = data[key];
    if (v === null || v === undefined) continue;
    if (!isPlain(v)) throw new Error(`${label}: ${key} must be object or null`);
  }
  return true;
}

export function writeProfile(storage, data) {
  validateShape(data, 'writeProfile');
  const previous = {};
  for (const key of KEYS) {
    try { previous[key] = storage.getItem(key); }
    catch (e) { throw new Error(`snapshot failed for ${key}: ${e.message}`); }
  }
  const written = [];
  try {
    for (const key of KEYS) {
      const v = data[key];
      if (v === null || v === undefined) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(v));
      written.push(key);
    }
    return true;
  } catch (writeErr) {
    const rollbackErrors = [];
    for (const key of written) {
      try {
        if (previous[key] === null || previous[key] === undefined) storage.removeItem(key);
        else storage.setItem(key, previous[key]);
      } catch (re) {
        rollbackErrors.push(`${key}: ${re.message}`);
      }
    }
    let msg = `writeProfile failed: ${writeErr.message}`;
    if (rollbackErrors.length) msg += `; rollback failed: ${rollbackErrors.join('; ')}`;
    throw new Error(msg);
  }
}

export function sameProfile(a, b) {
  return deepEqual(a, b);
}

// Stable across browsers and PostgreSQL jsonb key ordering.
export async function profileDigest(data) {
  validateShape(data, 'profile');
  const canonical = JSON.stringify(data, (_key, value) => {
    if (!isPlain(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  const bytes = new TextEncoder().encode(canonical);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function classifySync({localDigest, remoteDigest, remoteRevision, baseline, localEmpty = false}) {
  if (remoteRevision === null) return baseline ? 'missing' : 'new';
  if (localDigest === remoteDigest) return 'current';
  if (!baseline) return localEmpty ? 'pull' : 'unlinked';
  if (localDigest === baseline.digest) return 'pull';
  return remoteRevision === baseline.revision ? 'push' : 'conflict';
}
