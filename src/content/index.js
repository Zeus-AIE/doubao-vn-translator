import { DEFAULTS, getTranslationEngine, loadSettings, SETTINGS_KEY } from '../shared/settings.js';
import { startInbound } from './inbound.js';
import { startOutbound } from './outbound.js';
import { startUiTranslator } from './ui-translator.js';

let settings = await loadSettings();
let notice;
let noticeTimer;
let translationFrame;

function getTranslationFrame() {
  if (translationFrame?.element.isConnected) return translationFrame.ready;
  const element = document.createElement('iframe');
  const frameId = crypto.randomUUID();
  element.hidden = true;
  element.allow = 'translator';
  element.src = chrome.runtime.getURL(`src/shared/translator-frame.html#${frameId}`);
  const frame = { element, ready: null };
  frame.ready = new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 1200);
    element.addEventListener('load', () => {
      clearTimeout(timer);
      frame.ready = Promise.resolve(frameId);
      resolve(frameId);
    }, { once: true });
  });
  translationFrame = frame;
  document.body.append(element);
  return frame.ready;
}

async function request(message) {
  const engine = getTranslationEngine(settings, message.direction);
  const frameId = engine === 'google' ? await getTranslationFrame() : null;
  const reply = await chrome.runtime.sendMessage({ ...message, frameId });
  if (!reply?.ok) throw new Error(reply?.error || 'Không kết nối được với bộ dịch.');
  return reply.value;
}

function notify(message) {
  if (!notice?.isConnected) {
    notice = document.createElement('aside');
    notice.className = 'db-vn-notice db-vn-translation';
    notice.setAttribute('role', 'status');
    document.body.append(notice);
  }
  notice.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => notice.remove(), 5000);
}

const getSettings = () => settings;
startOutbound(getSettings, request, notify);
const configureInbound = startInbound(getSettings, request, notify);
const configureUi = startUiTranslator(getSettings, request, notify);
configureInbound(settings);
configureUi(settings);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[SETTINGS_KEY]) return;
  const previous = settings;
  settings = { ...DEFAULTS, ...changes[SETTINGS_KEY].newValue };
  configureInbound(settings, previous);
  configureUi(settings, previous);
  if (!settings.enabled || (settings.engine === 'llm' && getTranslationEngine(settings, 'outbound') !== 'google')) {
    translationFrame?.element.remove();
  }
  if (!settings.enabled) notice?.remove();
});
