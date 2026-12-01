export const PROTECTED = 'pre, code, .katex, .math, svg, style, script, .db-vn-translation';
export const COMPOSER = '#input-engine-container, [data-testid="chat_input"], form';
export const CHAT_INPUT = '#input-engine-container [data-testid="chat_input_input"] [contenteditable="true"], [data-testid="chat_input_input"] textarea, textarea[data-testid="chat_input_input"], [data-testid="chat_input_input"][contenteditable="true"], [data-testid="chat_input"] textarea, [data-testid="chat_input"] [contenteditable="true"]';
export const EDITABLE = 'textarea, input, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';
export const SEND = '[data-testid="chat_input_send_button"], #flow-end-msg-send, button[aria-label="发送"], button[aria-label="发送消息"], button[aria-label="Gửi"], button[aria-label="Gửi tin nhắn"]';
export const STOP = '#input-engine-container [data-testid="chat_input_local_break_button"], [data-testid="chat_input_stop_button"], [data-testid="chat_input_stop_generate_button"], button[aria-label="Stop generating"], button[title="停止生成"], [aria-label="停止生成"], [aria-label="停止回答"], [aria-label="Dừng tạo"], [aria-label="Dừng trả lời"], [title="Dừng tạo"]';
export const BUTTONS = 'button, [role="button"]';
export const USER_MESSAGE = '[data-testid="send_message"], [data-message-author-role="user"]';
export const BOT_MESSAGE = '[data-testid="receive_message"], [data-message-author-role="assistant"]';
export const REPLY_TEXT = '[data-testid="message_text_content"]';
export const MESSAGE_BODY = '[data-testid="message_content"], [id^="markdown-content-"], .flow-markdown-body, .md-box-root';
export const CHAT_BODY = `${MESSAGE_BODY}, ${REPLY_TEXT}`;
export const CHAT_CONTENT = `${USER_MESSAGE}, ${BOT_MESSAGE}, ${CHAT_BODY}`;
export const CHAT_UI = '[data-testid="message_action_bar"], [data-testid="suggest_message_item"], [data-testid="suggest_message_list"]';
export const SELECTION_TOOLBAR = '[data-word-selection-toolbar="true"]';
export const TRANSLATION_BLOCK = 'p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, div, a';
export const CHAT_CONTROL_LABELS = new Set(['展开全部', '收起全部', '已完成思考']);
export const CHAT_TIME = '[data-testid="message_action_bar"] time';
export const UI_ATTRIBUTES = ['placeholder', 'title', 'aria-label'];
export const UI_ATTRIBUTE_SELECTOR = UI_ATTRIBUTES.map(name => `[${name}]`).join(', ');
export const COPY_EXCLUDE = 'script, style, iframe, object, embed, button, input, textarea, select, [role="button"]';
export const OWN_TRANSLATION = '.db-vn-translation';
export const isVisible = element => element.getClientRects().length > 0 &&
  getComputedStyle(element).visibility === 'visible';

export function findSendButton(input) {
  const root = input.closest(COMPOSER);
  return [...(root?.querySelectorAll(SEND) ?? []), ...document.querySelectorAll(SEND)].find(isVisible);
}

export function isGenerating() {
  return [...document.querySelectorAll(`${STOP}, ${REPLY_TEXT}[data-streaming="true"]`)]
    .some(element => !element.closest(OWN_TRANSLATION) && isVisible(element)) ||
    [...document.querySelectorAll(BUTTONS)].some(button =>
      /^(停止生成|停止回答|Dừng tạo|Dừng trả lời|Stop generating)$/iu.test(button.textContent.trim()) &&
      isVisible(button));
}

export function findAssistantBodies() {
  const bodies = [];
  for (const message of document.querySelectorAll(BOT_MESSAGE)) {
    if (message.closest(`${USER_MESSAGE}, ${PROTECTED}`)) continue;
    const belongsToMessage = node => node.closest(BOT_MESSAGE) === message && !node.closest(PROTECTED);
    const reply = [...message.querySelectorAll(REPLY_TEXT)].filter(belongsToMessage);
    if (reply.length) {
      bodies.push(...reply);
    } else {
      const rendered = [...message.querySelectorAll('[id^="markdown-content-"], .flow-markdown-body, .md-box-root')]
        .find(belongsToMessage);
      if (rendered) bodies.push(rendered);
    }
  }
  return bodies;
}

export function findUserBodies() {
  return [...document.querySelectorAll(USER_MESSAGE)].flatMap(message =>
    [...message.querySelectorAll(REPLY_TEXT)].filter(node =>
      node.closest(USER_MESSAGE) === message && !node.closest(PROTECTED) && !node.querySelector(EDITABLE)));
}
