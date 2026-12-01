import { HAS_HAN } from '../shared/cache-manager.js';
import { stripSegmentMarkers } from '../shared/segments.js';
import { CHAT_BODY, CHAT_CONTENT, CHAT_CONTROL_LABELS, CHAT_TIME, CHAT_UI, EDITABLE, PROTECTED, REPLY_TEXT, SELECTION_TOOLBAR, UI_ATTRIBUTES, UI_ATTRIBUTE_SELECTOR } from './selectors.js';

const workStatus = /^已处理\s*(?:(\d+)\s*分(?:钟)?\s*)?(\d+)\s*秒$/u;
const excelStatus = 'Inspect uploaded Excel structure';

function allowed(element, attribute, key) {
  if (!element || element.closest(PROTECTED)) return false;
  if (element.closest(SELECTION_TOOLBAR)) return true;
  if ((CHAT_CONTROL_LABELS.has(key) || workStatus.test(key) || key === excelStatus) && element.closest(CHAT_CONTENT) &&
      !element.closest(`${REPLY_TEXT}, ${EDITABLE}`)) return true;
  if (element.closest(CHAT_BODY)) return false;
  if (element.closest(CHAT_CONTENT) && !element.closest(CHAT_UI)) return false;
  const editor = element.closest(EDITABLE);
  return !editor || (editor === element && Boolean(attribute));
}

function localizeTime(value) {
  const relative = /^(今天|昨天|前天)(\s+\d{1,2}:\d{2})?$/u.exec(value);
  if (relative) {
    const days = { 今天: 'Hôm nay', 昨天: 'Hôm qua', 前天: 'Hôm kia' };
    return days[relative[1]] + (relative[2] ?? '');
  }
  const date = /^(?:(\d{4})年\s*)?(\d{1,2})月\s*(\d{1,2})日(\s+\d{1,2}:\d{2})?$/u.exec(value);
  if (!date) return null;
  const [, year, month, day, time] = date;
  return `${day}/${month}${year ? `/${year}` : ''}${time ?? ''}`;
}

function read(node, attribute) {
  return attribute ? node.getAttribute(attribute) : node.data;
}

function write(node, attribute, value) {
  if (attribute) node.setAttribute(attribute, value);
  else node.data = value;
}

export function startUiTranslator(getSettings, request, notify) {
  const roots = new Set();
  const known = new Map();
  const translatedNodes = new Map();
  let generation = 0;
  let timer;
  let busy = false;

  function scanRoot(root, entries) {
    const record = (node, attribute) => {
      const original = read(node, attribute);
      const key = original?.trim();
      if (!key || key.length > 240) return;
      if (!allowed(attribute ? node : node.parentElement, attribute, key)) return;
      const cleaned = stripSegmentMarkers(key);
      if (!cleaned) return;
      const duration = workStatus.exec(cleaned);
      const account = /^豆包号\s*[:：]\s*(\S+)$/u.exec(key);
      const local = duration ? `Đã xử lý ${duration[1] ? `${duration[1]} phút ` : ''}${duration[2]} giây`
        : cleaned === excelStatus ? 'Kiểm tra cấu trúc tệp Excel đã tải lên'
        : account ? `ID Doubao: ${account[1]}`
        : !attribute && node.parentElement.closest(CHAT_TIME) ? localizeTime(key) : null;
      if (local || cleaned !== key || HAS_HAN.test(cleaned)) {
        entries.push({ node, attribute, original, key: cleaned, rawKey: key, local: local ?? (!HAS_HAN.test(cleaned) ? cleaned : null) });
      }
    };
    if (root.nodeType === Node.TEXT_NODE) {
      record(root, null);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || !root.isConnected) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      record(node, null);
    }
    for (const element of [root, ...root.querySelectorAll(UI_ATTRIBUTE_SELECTOR)]) {
      for (const attribute of UI_ATTRIBUTES) {
        if (element.hasAttribute(attribute)) record(element, attribute);
      }
    }
  }

  async function flush() {
    if (busy || !roots.size) return;
    busy = true;
    const revision = generation;
    const entries = [];
    for (const node of translatedNodes.keys()) {
      if (!node.isConnected) translatedNodes.delete(node);
    }
    const currentRoots = [...roots].filter(root => {
      for (let parent = root.parentNode; parent; parent = parent.parentNode) {
        if (roots.has(parent)) return false;
      }
      return true;
    });
    roots.clear();
    try {
      for (const root of currentRoots) scanRoot(root, entries);
      const keys = [...new Set(entries.filter(entry => !entry.local).map(entry => entry.key))]
        .filter(key => !known.has(key));
      for (let index = 0; index < keys.length && revision === generation; index += 100) {
        const strings = keys.slice(index, index + 100);
        const { translations, error } = await request({ type: 'TRANSLATE_UI_BATCH', strings });
        if (revision !== generation) return;
        for (const key of strings) {
          if (Object.hasOwn(translations, key)) known.set(key, translations[key]);
          else if (!error) known.set(key, null);
        }
        if (error) notify(`Không thể dịch một số nhãn giao diện. ${error}`);
      }
      if (revision !== generation || !getSettings().localize) return;
      for (const { node, attribute, original, key, rawKey, local } of entries) {
        const translation = local ?? known.get(key);
        if (!translation || translation === rawKey || !node.isConnected || read(node, attribute) !== original) continue;
        if (!allowed(attribute ? node : node.parentElement, attribute, rawKey)) continue;
        const value = original.replace(rawKey, () => translation);
        if (!translatedNodes.has(node)) translatedNodes.set(node, new Map());
        translatedNodes.get(node).set(attribute, { original, value });
        write(node, attribute, value);
      }
    } catch (error) {
      if (revision === generation) notify(`Không thể cập nhật bản dịch giao diện. ${error.message}`);
    } finally {
      busy = false;
      if (roots.size) schedule();
    }
  }

  function schedule() {
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, 100);
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') {
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (!node.closest(PROTECTED) && (!node.closest(REPLY_TEXT) ||
                node.closest(SELECTION_TOOLBAR) || node.querySelector(SELECTION_TOOLBAR))) roots.add(node);
          } else if (node.nodeType === Node.TEXT_NODE && allowed(node.parentElement, null, node.data.trim())) {
            roots.add(node);
          }
        }
      } else if (record.type === 'attributes' || allowed(record.target.parentElement, null, record.target.data.trim())) {
        roots.add(record.target);
      }
    }
    if (roots.size) schedule();
  });

  return (settings, previous) => {
    document.documentElement.classList.toggle('db-vn-localize', settings.enabled && settings.localize);
    const keys = ['enabled', 'localize', 'harvestMode', 'engine', 'endpoint', 'model', 'apiKey'];
    if (previous && keys.every(key => previous[key] === settings[key])) return;
    generation++;
    observer.disconnect();
    known.clear();
    roots.clear();
    clearTimeout(timer);
    timer = undefined;
    for (const [node, attributes] of translatedNodes) {
      for (const [attribute, { original, value }] of attributes) {
        if (node.isConnected && read(node, attribute) === value) write(node, attribute, original);
      }
    }
    translatedNodes.clear();
    if (!settings.enabled || (!settings.localize && !settings.harvestMode)) return;
    observer.observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: UI_ATTRIBUTES,
    });
    roots.add(document.body);
    schedule();
  };
}
