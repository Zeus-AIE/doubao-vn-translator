import { HAS_HAN } from '../shared/cache-manager.js';
import { rememberSentOriginal } from './sent-originals.js';
import { CHAT_INPUT, COMPOSER, SEND, findSendButton, isVisible } from './selectors.js';

const isTextarea = input => input instanceof HTMLTextAreaElement;
const getText = input => isTextarea(input) ? input.value : input.innerText;

function isPureCode(text) {
  if (/^```[^\n]*\n[\s\S]*\n?```$/u.test(text) || /^`[^`\n]+`$/u.test(text)) return true;
  if (/^[{[]/u.test(text)) {
    try {
      JSON.parse(text);
      return true;
    } catch {
      // Continue with code heuristics.
    }
  }
  return text.split('\n').filter(line => line.trim()).every(line =>
    /^(?:\s*(?:[{}\[\]]+[;,]?\s*$|(?:const|let|var|function|class|import|export|def|return)\s+|<\/?[a-z][\w:-]*(?:\s|>|\/)|[\w$.]+\s*(?:\([^)]*\)[;{]?\s*$|[+*/-]?=\s*\S)))|^\s*\/\//iu.test(line));
}

function needsTranslation(text) {
  const prose = text.replace(/```[\s\S]*?```|`[^`\n]+`/gu, '');
  return text && !(HAS_HAN.test(prose) && !/[ăâđêôơưÀ-ỹ]/iu.test(prose)) && !isPureCode(text);
}

function updateInput(input, text) {
  if (isTextarea(input)) {
    const { set } = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    return true;
  }
  input.focus();
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(input);
  selection.removeAllRanges();
  selection.addRange(range);
  return document.execCommand('insertText', false, text);
}

export function startOutbound(getSettings, request, notify) {
  const pending = new WeakSet();
  const composing = new WeakSet();
  let bypass = false;

  function onComposition(event) {
    const input = event.target.closest?.(CHAT_INPUT);
    if (input && event.type === 'compositionstart') composing.add(input);
    else if (input) composing.delete(input);
  }

  async function intercept(event, input, button) {
    if (!input || composing.has(input) || button?.matches(':disabled, [aria-disabled="true"]')) return;
    const original = getText(input);
    if (!pending.has(input) && !needsTranslation(original.trim())) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (pending.has(input)) return;
    pending.add(input);
    const page = location.href;
    try {
      const translated = await request({ type: 'TRANSLATE_TEXT', direction: 'outbound', text: original });
      if (!getSettings().enabled || !getSettings().outbound || location.href !== page ||
          !input.isConnected || !isVisible(input) || composing.has(input) || getText(input) !== original) return;
      if (!updateInput(input, translated)) throw new Error('Không cập nhật được ô nhập liệu.');
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!getSettings().enabled || !getSettings().outbound || location.href !== page ||
          !input.isConnected || composing.has(input) || getText(input).trim() !== translated.trim()) return;
      bypass = true;
      const send = findSendButton(input);
      if (send?.matches(':disabled, [aria-disabled="true"]')) throw new Error('Nút gửi chưa sẵn sàng.');
      rememberSentOriginal(translated, original);
      if (send) {
        send.click();
      } else if (button?.isConnected) {
        button.click();
      } else {
        input.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true, cancelable: true, composed: true,
        }));
      }
    } catch (error) {
      notify(`Không thể dịch hoặc gửi tin nhắn. ${error.message}`);
    } finally {
      bypass = false;
      pending.delete(input);
    }
  }

  window.addEventListener('compositionstart', onComposition, true);
  window.addEventListener('compositionend', onComposition, true);
  window.addEventListener('keydown', event => {
    const settings = getSettings();
    if (bypass || !settings.enabled || !settings.outbound || event.defaultPrevented ||
        event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
        event.isComposing || event.keyCode === 229) return;
    const input = event.target.closest?.(CHAT_INPUT);
    if (input) void intercept(event, input);
  }, true);
  window.addEventListener('click', event => {
    const settings = getSettings();
    if (bypass || !settings.enabled || !settings.outbound || event.defaultPrevented) return;
    const button = event.target.closest?.(SEND);
    if (!button) return;
    const root = button.closest(COMPOSER);
    const input = [...(root?.querySelectorAll(CHAT_INPUT) ?? []), ...document.querySelectorAll(CHAT_INPUT)]
      .find(isVisible);
    void intercept(event, input, button);
  }, true);
}
