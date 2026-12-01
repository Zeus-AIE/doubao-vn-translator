const translators = new Map();

function pair(sourceLanguage, targetLanguage) {
  return {
    sourceLanguage: sourceLanguage === 'zh-CN' ? 'zh' : sourceLanguage,
    targetLanguage: targetLanguage === 'zh-CN' ? 'zh' : targetLanguage,
  };
}

export async function builtinAvailability(sourceLanguage, targetLanguage) {
  if (!('Translator' in self)) return 'unavailable';
  try {
    return await self.Translator.availability(pair(sourceLanguage, targetLanguage));
  } catch {
    return 'unavailable';
  }
}

export async function translateBuiltin(text, sourceLanguage, targetLanguage) {
  const options = pair(sourceLanguage, targetLanguage);
  const key = JSON.stringify(options);
  if (!translators.has(key)) {
    const pending = builtinAvailability(sourceLanguage, targetLanguage)
      .then(status => status === 'available' ? self.Translator.create(options) : null);
    translators.set(key, pending);
  }
  const pending = translators.get(key);
  try {
    const translator = await pending;
    const result = await translator?.translate(text);
    if (typeof result === 'string' && result.trim()) return result;
  } catch {
    // The caller uses the network adapter if the model stops working.
  }
  if (translators.get(key) === pending) translators.delete(key);
  return null;
}

export async function downloadBuiltin(sourceLanguage, targetLanguage, onProgress) {
  const translator = await self.Translator.create({
    ...pair(sourceLanguage, targetLanguage),
    monitor(monitor) {
      monitor.addEventListener('downloadprogress', event => onProgress(event.loaded));
    },
  });
  translator.destroy();
  onProgress(1);
}
