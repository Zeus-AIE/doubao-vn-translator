export const SETTINGS_KEY = 'settings';
export const DEFAULTS = {
  enabled: true,
  outbound: true,
  inbound: true,
  localize: true,
  displayMode: 'vietnamese',
  engine: 'google',
  outboundEngine: 'inherit',
  endpoint: '',
  apiKey: '',
  model: '',
  harvestMode: false,
};

export function getTranslationEngine(settings, direction) {
  return direction === 'outbound' && settings.outboundEngine !== 'inherit'
    ? settings.outboundEngine ?? settings.engine
    : settings.engine;
}

export async function loadSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULTS, ...data[SETTINGS_KEY] };
}
