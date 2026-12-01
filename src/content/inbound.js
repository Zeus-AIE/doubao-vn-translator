import { HAS_HAN } from '../shared/cache-manager.js';
import { getSentOriginal } from './sent-originals.js';
import { COPY_EXCLUDE, PROTECTED, SELECTION_TOOLBAR, TRANSLATION_BLOCK, findAssistantBodies, findUserBodies, isGenerating } from './selectors.js';

function textGroups(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const groups = [];
  let group;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches(`${PROTECTED}, ${SELECTION_TOOLBAR}, ${TRANSLATION_BLOCK}, br`)) group = undefined;
      continue;
    }
    if (node.parentElement.closest(`${PROTECTED}, ${SELECTION_TOOLBAR}`)) continue;
    const nearest = node.parentElement.closest(TRANSLATION_BLOCK);
    const block = nearest && root.contains(nearest) ? nearest : root;
    if (!group || group.block !== block) {
      group = { block, nodes: [], text: '' };
      groups.push(group);
    }
    group.nodes.push(node);
    group.text += node.data;
  }
  return groups.filter(group => HAS_HAN.test(group.text));
}

const getSegments = root => textGroups(root).map(group => group.text.trim());

function renderTranslation(source, segments, original) {
  const copy = source.cloneNode(true);
  if (original !== undefined) {
    copy.textContent = original;
    copy.style.whiteSpace = 'pre-wrap';
  } else textGroups(copy).forEach(({ nodes, text }, index) => {
    const translated = text.replace(text.trim(), () => segments[index]);
    nodes[0].data = translated;
    for (const node of nodes.slice(1)) node.data = '';
  });
  copy.querySelectorAll(`${COPY_EXCLUDE}, ${SELECTION_TOOLBAR}`).forEach(element => element.remove());
  for (const element of [copy, ...copy.querySelectorAll('[id]')]) {
    if (!element.closest('svg')) element.removeAttribute('id');
  }
  const block = document.createElement('section');
  block.className = 'db-vn-translation';
  block.lang = 'vi';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  block.append(toggle, copy);
  return { block, toggle };
}

function setOriginalVisibility(view, hide) {
  view.block.dataset.hideOriginal = String(hide);
  view.toggle.textContent = hide ? 'Hiện bản gốc' : 'Ẩn bản gốc';
  view.toggle.setAttribute('aria-expanded', String(!hide));
}

export function startInbound(getSettings, request, notify) {
  const views = new Map();
  const pending = new WeakMap();
  const failures = new WeakMap();
  let timeout;
  let generation = 0;

  async function scan() {
    if (!getSettings().enabled || !getSettings().inbound) return;
    for (const [source, view] of views) {
      if (!source.isConnected || source.nextElementSibling !== view.block) {
        view.block.remove();
        views.delete(source);
      }
    }
    const users = new Set(findUserBodies());
    const sources = isGenerating() ? users : [...users, ...findAssistantBodies()];
    for (const source of sources) {
      const original = users.has(source) ? getSentOriginal(source) : undefined;
      const segments = getSegments(source);
      const signature = JSON.stringify(segments);
      const previous = views.get(source);
      if (previous?.signature === signature || pending.has(source)) continue;
      const failure = failures.get(source);
      if (failure?.signature === signature && Date.now() < failure.retryAfter) continue;
      if (previous) {
        previous.block.remove();
        views.delete(source);
      }
      if (segments.length || original !== undefined) {
        void translate(source, signature, segments, generation, users.has(source), original);
      }
    }
  }

  async function translate(source, signature, segments, revision, sent, original) {
    const currentSignature = () => JSON.stringify(getSegments(source));
    pending.set(source, revision);
    try {
      const translations = original === undefined
        ? await request({ type: 'TRANSLATE_TEXT', direction: 'inbound', segments })
        : segments;
      if (generation !== revision || !source.isConnected || currentSignature() !== signature ||
          (!sent && isGenerating())) return;
      if (translations.length !== segments.length) {
        throw new Error('Số đoạn dịch không khớp.');
      }
      const view = { ...renderTranslation(source, translations, original), signature };
      setOriginalVisibility(view, getSettings().displayMode === 'vietnamese');
      view.toggle.addEventListener('click', () =>
        setOriginalVisibility(view, view.block.dataset.hideOriginal !== 'true'));
      source.insertAdjacentElement('afterend', view.block);
      views.set(source, view);
      failures.delete(source);
    } catch (error) {
      if (generation !== revision) return;
      failures.set(source, { signature, retryAfter: Date.now() + 15000 });
      notify(`Không thể dịch tin nhắn. ${error.message}`);
    } finally {
      pending.delete(source);
      if (source.isConnected && (generation !== revision || currentSignature() !== signature)) schedule();
    }
  }

  function schedule() {
    clearTimeout(timeout);
    timeout = setTimeout(scan, 750);
  }
  const observer = new MutationObserver(schedule);

  return (settings, previous) => {
    const active = settings.enabled && settings.inbound;
    const engineChanged = previous && ['engine', 'endpoint', 'model', 'apiKey'].some(key => settings[key] !== previous[key]);
    if (!active || engineChanged) {
      generation++;
      for (const { block } of views.values()) block.remove();
      views.clear();
    }
    if (!active) {
      clearTimeout(timeout);
      observer.disconnect();
      return;
    }
    if (settings.displayMode !== previous?.displayMode) {
      for (const view of views.values()) setOriginalVisibility(view, settings.displayMode === 'vietnamese');
    }
    observer.observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['aria-label', 'title', 'hidden', 'class', 'style', 'data-testid', 'data-streaming'],
    });
    schedule();
  };
}
