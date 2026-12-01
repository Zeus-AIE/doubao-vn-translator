import { translateBuiltin } from './chrome-builtin-translator.js';

const frameId = location.hash.slice(1);
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!frameId || message?.type !== 'TRANSLATE_BUILTIN' || message.frameId !== frameId ||
      sender.id !== chrome.runtime.id || sender.tab) return false;
  translateBuiltin(message.text, message.source, message.target).then(reply, () => reply(null));
  return true;
});
