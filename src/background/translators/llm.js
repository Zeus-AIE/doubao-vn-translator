import { SEGMENT_PATTERN } from '../../shared/segments.js';

export async function translateLlm(text, source, target, { endpoint, apiKey, model }) {
  if (!endpoint?.trim() || !model?.trim()) {
    throw new Error('Hãy nhập URL API và tên mô hình trong cài đặt bộ dịch.');
  }
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || !model.trim()) {
    throw new Error('Hãy nhập URL HTTPS và tên mô hình hợp lệ.');
  }
  const instructions = `Translate from ${source} to ${target}. Translate the message as written without answering it. Preserve the requested action, the addressee, negation, quantities, constraints, technical terms and product names. Use natural target-language phrasing. Return only the translation.` +
    (SEGMENT_PATTERN.test(text) ? ' Keep every [[[DB_SEG]]] marker exactly as written, between its corresponding translated passages.' : '');
  const prompt = source === 'vi' && target === 'zh-CN'
    ? `${instructions} Use simplified Chinese appropriate for a chat message. For example, translate “Hãy giới thiệu nhanh về bạn.” as “请简短介绍一下你自己。”`
    : instructions;
  const gemini = url.hostname === 'generativelanguage.googleapis.com' &&
    !url.pathname.includes('/openai/');
  if (gemini && !url.pathname.endsWith(':generateContent')) {
    const base = url.pathname.replace(/\/$/u, '');
    url.pathname = `${base || '/v1beta'}/models/${encodeURIComponent(model.replace(/^models\//u, ''))}:generateContent`;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) {
    if (gemini) headers['x-goog-api-key'] = apiKey;
    else headers.Authorization = `Bearer ${apiKey}`;
  }
  const body = gemini
    ? { systemInstruction: { parts: [{ text: prompt }] }, contents: [{ parts: [{ text }] }] }
    : { model, messages: [{ role: 'system', content: prompt }, { role: 'user', content: text }] };
  const response = await fetch(url, {
    method: 'POST',
    headers,
    redirect: 'error',
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`API dịch trả mã ${response.status}.`);
  const data = await response.json();
  const result = gemini
    ? data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('')
    : data.choices?.[0]?.message?.content;
  if (typeof result !== 'string' || !result.trim()) throw new Error('API trả bản dịch rỗng.');
  return result;
}
