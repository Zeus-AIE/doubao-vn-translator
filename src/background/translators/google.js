const MAX_CHARS = 4000;
const MAX_ENCODED_LENGTH = 7000;
const CACHE_LIMIT = 256;
const cache = new Map();

export function* chunkText(text) {
  const characters = Array.from(text);
  for (let start = 0; start < characters.length;) {
    let end = start;
    let encodedLength = 0;
    while (end < characters.length && end - start < MAX_CHARS) {
      const length = new URLSearchParams({ q: characters[end] }).toString().length - 2;
      if (encodedLength + length > MAX_ENCODED_LENGTH) break;
      encodedLength += length;
      end++;
    }
    if (end < characters.length) {
      const minimum = Math.max(start, end - Math.min(600, Math.floor((end - start) / 3)));
      let boundary = end;
      while (boundary > minimum && !/\s|[。！？.!?]/u.test(characters[boundary - 1])) {
        boundary--;
      }
      if (boundary > minimum) end = boundary;
    }
    yield characters.slice(start, end).join('');
    start = end;
  }
}

async function requestTranslation(text, source, target) {
  let translated = '';
  for (const chunk of chunkText(text)) {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.search = new URLSearchParams({ client: 'gtx', sl: source, tl: target, dt: 't', q: chunk });
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Google Translate trả mã ${response.status}.`);
    const data = await response.json();
    const result = data[0]?.map(segment => segment[0] ?? '').join('');
    if (!result?.trim() && chunk.trim()) throw new Error('Google Translate trả bản dịch rỗng.');
    if (!result) {
      translated += chunk;
      continue;
    }
    const trailing = chunk.match(/\s+$/u)?.[0] ?? '';
    translated += trailing ? result.trimEnd() + trailing : result;
  }
  return translated;
}

export function translateGoogle(text, source, target) {
  const key = JSON.stringify([source, target, text]);
  if (!cache.has(key)) {
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    const pending = requestTranslation(text, source, target).catch(error => {
      if (cache.get(key) === pending) cache.delete(key);
      throw error;
    });
    cache.set(key, pending);
  }
  return cache.get(key);
}
