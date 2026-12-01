import { lookupUi, UI_CACHE_KEY } from '../shared/cache-manager.js';
import { DIRECTIONS, SEGMENT_MARKER, SEGMENT_PATTERN, stripSegmentMarkers } from '../shared/segments.js';
import { getTranslationEngine, loadSettings } from '../shared/settings.js';
import { translateGoogle } from './translators/google.js';
import { translateLlm } from './translators/llm.js';

let uiQueue = Promise.resolve();
const conversationRequests = new Map();

async function translateSingle(text, translate) {
  const cleaned = stripSegmentMarkers(text);
  if (!cleaned) throw new Error('Nội dung dịch trống.');
  const result = stripSegmentMarkers(await translate(cleaned));
  if (!result) throw new Error('Bộ dịch trả về bản dịch rỗng.');
  return result;
}

async function translateWithFallback(text, source, target, frameId) {
  if (frameId) {
    try {
      const translation = await chrome.runtime.sendMessage({
        type: 'TRANSLATE_BUILTIN', frameId, text, source, target,
      });
      if (typeof translation === 'string' && translation.trim()) return translation;
    } catch {
      // The tab or the translator frame may have gone away during the request.
    }
  }
  return translateGoogle(text, source, target);
}

async function translateBatch(segments, translate) {
  const results = [];
  let batch = [];
  let size = 0;
  async function flush() {
    if (!batch.length) return;
    if (batch.length === 1) {
      results.push(await translateSingle(batch[0], translate));
    } else {
      const result = await translate(batch.join(`\n${SEGMENT_MARKER}\n`));
      const parts = result.split(SEGMENT_PATTERN).map(stripSegmentMarkers);
      if (parts.length === batch.length && parts.every(Boolean)) results.push(...parts);
      else for (const segment of batch) results.push(await translateSingle(segment, translate));
    }
    batch = [];
    size = 0;
  }
  for (const raw of segments) {
    const segment = stripSegmentMarkers(raw);
    if (!segment) {
      await flush();
      results.push('');
      continue;
    }
    if (size + segment.length > 3900) await flush();
    batch.push(segment);
    size += segment.length + SEGMENT_MARKER.length + 2;
  }
  await flush();
  return results;
}

async function handle(message) {
  if (message.type === 'CLEAR_UI_CACHE') {
    await chrome.storage.local.remove(UI_CACHE_KEY);
    return null;
  }
  const settings = await loadSettings();
  if (!settings.enabled) throw new Error('Tiện ích đã tắt.');
  const selected = getTranslationEngine(settings, message.type === 'TRANSLATE_TEXT' ? message.direction : null);
  const engine = selected === 'llm'
    ? (text, source, target) => translateLlm(text, source, target, settings)
    : selected === 'google-direct' ? translateGoogle
    : (text, source, target) => translateWithFallback(text, source, target, message.frameId);
  if (message.type === 'TRANSLATE_UI_BATCH') {
    if (!settings.localize && !settings.harvestMode) return { translations: {} };
    const strings = Array.isArray(message.strings)
      ? message.strings.filter(value => typeof value === 'string' && value.length <= 240).slice(0, 100)
      : [];
    return lookupUi(strings, settings.harvestMode, values => settings.localize
      ? translateBatch(values, text => engine(text, 'zh-CN', 'vi'))
      : []);
  }

  const direction = Object.hasOwn(DIRECTIONS, message.direction) && DIRECTIONS[message.direction];
  if (!direction || !settings[message.direction]) throw new Error('Chế độ dịch đã tắt.');
  const translate = text => engine(text, ...direction);
  if (message.direction === 'inbound' && Array.isArray(message.segments) &&
      message.segments.length > 0 && message.segments.every(value => typeof value === 'string' && value.trim())) {
    return translateBatch(message.segments, translate);
  }
  if (typeof message.text !== 'string' || !message.text.trim()) throw new Error('Nội dung dịch trống.');
  return translateSingle(message.text, translate);
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const doubao = sender.id === chrome.runtime.id && sender.url?.startsWith('https://www.doubao.com/');
  const popup = sender.url === chrome.runtime.getURL('src/popup/popup.html');
  let pending;
  if ((doubao && message?.type === 'TRANSLATE_UI_BATCH') || (popup && message?.type === 'CLEAR_UI_CACHE')) {
    pending = uiQueue.then(() => handle(message));
    uiQueue = pending.catch(() => {});
  } else if (doubao && message?.type === 'TRANSLATE_TEXT') {
    const key = JSON.stringify(message);
    pending = conversationRequests.get(key);
    if (!pending) {
      pending = handle(message).finally(() => conversationRequests.delete(key));
      conversationRequests.set(key, pending);
    }
  } else {
    return false;
  }
  pending.then(value => reply({ ok: true, value }), error => reply({ ok: false, error: error.message }));
  return true;
});
