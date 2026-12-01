import { stripSegmentMarkers } from './segments.js';

export const UI_CACHE_KEY = 'uiTranslationCache';
export const HARVEST_KEY = 'harvestedUiStrings';
export const HAS_HAN = /\p{Script=Han}/u;

let dictionary;
function loadDictionary() {
  dictionary ??= fetch(chrome.runtime.getURL('src/shared/ui-dict.json'))
    .then(response => {
      if (!response.ok) throw new Error('Không tải được từ điển giao diện.');
      return response.json();
    })
    .then(data => new Map(Object.entries(data)))
    .catch(error => {
      dictionary = undefined;
      throw error;
    });
  return dictionary;
}

// Called by the worker's UI queue so storage updates from different tabs cannot overlap.
export async function lookupUi(strings, harvestMode, translateBatch) {
  const [local, stored] = await Promise.all([
    loadDictionary(),
    chrome.storage.local.get([UI_CACHE_KEY, HARVEST_KEY]),
  ]);
  const cache = new Map(Object.entries(stored[UI_CACHE_KEY] ?? {}));
  const harvested = new Set(stored[HARVEST_KEY] ?? []);
  const results = new Map();
  const missing = [];
  const initialHarvestSize = harvested.size;

  for (const value of new Set(strings)) {
    if (!HAS_HAN.test(value)) continue;
    if (harvestMode && !local.has(value)) harvested.add(value);
    const translation = local.get(value) ?? stripSegmentMarkers(cache.get(value) ?? '');
    if (translation) results.set(value, translation);
    else missing.push(value);
  }
  if (harvested.size !== initialHarvestSize) {
    await chrome.storage.local.set({ [HARVEST_KEY]: [...harvested] });
  }

  if (missing.length) {
    let translations;
    try {
      translations = await translateBatch(missing);
    } catch (error) {
      return { translations: Object.fromEntries(results), error: error.message };
    }
    for (const [index, value] of missing.entries()) {
      const translation = translations[index]?.trim();
      if (!translation) continue;
      cache.set(value, translation);
      results.set(value, translation);
    }
    if (translations.some(Boolean)) {
      await chrome.storage.local.set({ [UI_CACHE_KEY]: Object.fromEntries(cache) });
    }
  }
  return { translations: Object.fromEntries(results) };
}

export async function exportHarvestedJson() {
  const stored = await chrome.storage.local.get(HARVEST_KEY);
  return JSON.stringify(
    Object.fromEntries([...new Set(stored[HARVEST_KEY] ?? [])].sort().map(value => [value, ''])),
    null,
    2,
  );
}
