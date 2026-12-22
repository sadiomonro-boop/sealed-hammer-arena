// duel-log.js — canonical duel log, short hash, JSON export and import.
//
// The log is the full record of a duel: seed, both bots, the 30 orders
// and every settled event of both playings. Exported as JSON it can be
// imported anywhere and replayed order by order; its hash is the short
// fingerprint shown large on the arena and replay screens.

// Canonical JSON: object keys sorted at every depth, so the same duel
// always serialises to the same bytes no matter who built the object.
export function canonicalLog(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalLog).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalLog(value[k])).join(',') + '}';
}

// Short hex fingerprint of a duel log (FNV-1a, 32-bit, 8 hex digits).
// Same seed + same bots -> same log -> same hash, every time.
export function duelLogHash(duel) {
  const text = canonicalLog(duel);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// Export a finished duel as a downloadable JSON log string.
export function exportDuelLog(duel) {
  return JSON.stringify({
    format: 'botarena-duel-log/v1',
    hash: duelLogHash(duel),
    duel,
  }, null, 2);
}

// Import a duel log from JSON text (file or paste). Throws with a
// plain message when the text is not a BotArena duel log, and when
// the stored hash does not match the log it carries.
export function importDuelLog(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text).trim());
  } catch (err) {
    throw new Error('not JSON: ' + err.message);
  }
  const duel = parsed && parsed.duel ? parsed.duel : parsed;
  if (!duel || !Array.isArray(duel.playings) || duel.playings.length !== 2 ||
      !Array.isArray(duel.orders) || typeof duel.seed !== 'number') {
    throw new Error('not a BotArena duel log (needs seed, orders, two playings)');
  }
  for (const playing of duel.playings) {
    if (!Array.isArray(playing.events) || playing.events.length !== duel.orders.length) {
      throw new Error('duel log playing does not match its orders');
    }
  }
  const hash = duelLogHash(duel);
  if (parsed.hash && parsed.hash !== hash) {
    throw new Error('log hash mismatch: file says ' + parsed.hash + ', log hashes to ' + hash);
  }
  return { duel, hash };
}
