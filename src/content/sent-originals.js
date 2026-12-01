import { findUserBodies } from './selectors.js';

const originals = new WeakMap();
const pending = [];
const normalize = text => text.trim().replace(/\s+/gu, ' ');

export function rememberSentOriginal(translated, original) {
  const now = Date.now();
  while (pending.length && (pending[0].expires < now || pending.length >= 20)) pending.shift();
  pending.push({
    translated: normalize(translated),
    original,
    existing: new WeakSet(findUserBodies()),
    expires: now + 30000,
  });
}

export function getSentOriginal(body) {
  const translated = normalize(body.innerText);
  const known = originals.get(body);
  if (known?.translated === translated) return known.original;
  const index = pending.findIndex(entry => entry.expires >= Date.now() &&
    entry.translated === translated && !entry.existing.has(body));
  if (index === -1) return undefined;
  const [entry] = pending.splice(index, 1);
  originals.set(body, { translated, original: entry.original });
  return entry.original;
}
