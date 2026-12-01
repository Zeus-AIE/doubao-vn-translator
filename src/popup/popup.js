import { exportHarvestedJson } from '../shared/cache-manager.js';
import { builtinAvailability, downloadBuiltin } from '../shared/chrome-builtin-translator.js';
import { loadSettings, SETTINGS_KEY } from '../shared/settings.js';

const form = document.getElementById('settings');
const status = document.getElementById('status');
const llmOptions = document.getElementById('llm-options');
let settings;
let writes = Promise.resolve();

const badge = document.getElementById('builtin-badge');
const download = document.getElementById('download-pack');
const progress = document.getElementById('pack-progress');
const packStatus = document.getElementById('pack-status');
const pairs = [['vi', 'zh'], ['zh', 'vi']];
let availability = [];

async function refreshPackStatus() {
  availability = await Promise.all(pairs.map(pair => builtinAvailability(...pair)));
  const state = availability.includes('unavailable') ? 'unsupported'
    : availability.every(value => value === 'available') ? 'available'
    : 'downloadable';
  badge.dataset.state = state;
  badge.textContent = { available: 'Available', downloadable: 'Downloadable', unsupported: 'Unsupported' }[state];
  download.disabled = state !== 'downloadable';
  return state;
}

download.addEventListener('click', async () => {
  download.disabled = true;
  progress.hidden = false;
  const fractions = availability.map(value => Number(value === 'available'));
  const updateProgress = (index, value) => {
    fractions[index] = value;
    progress.value = (fractions[0] + fractions[1]) / 2;
  };
  progress.value = (fractions[0] + fractions[1]) / 2;
  packStatus.textContent = 'Đang tải gói ngôn ngữ…';
  let error;
  try {
    const first = availability.findIndex(value => value !== 'available');
    if (first !== -1) {
      // Start within the click. Chrome can consume activation during create().
      await downloadBuiltin(...pairs[first], value => updateProgress(first, value));
      const other = 1 - first;
      if (await builtinAvailability(...pairs[other]) === 'available') {
        await downloadBuiltin(...pairs[other], value => updateProgress(other, value));
      }
    }
  } catch (failure) {
    error = failure;
  }
  const state = await refreshPackStatus();
  if (state === 'available') {
    progress.value = 1;
    packStatus.textContent = 'Đã sẵn sàng dịch ngoại tuyến hai chiều.';
  } else if (error) {
    packStatus.textContent = `Chrome chưa tải được gói ngôn ngữ. ${error.message}`;
  } else {
    packStatus.textContent = 'Chọn tải lần nữa để kích hoạt chiều dịch còn lại.';
  }
});

void refreshPackStatus();

function showStatus(message) {
  status.textContent = message;
}

function updateEngine() {
  llmOptions.hidden = form.elements.engine.value !== 'llm' && form.elements.outboundEngine.value !== 'llm';
}

try {
  settings = await loadSettings();
  for (const control of form.elements) {
    if (!Object.hasOwn(settings, control.name)) continue;
    if (control.type === 'checkbox') control.checked = settings[control.name];
    else control.value = settings[control.name];
  }
  updateEngine();
} catch (error) {
  showStatus(`Không tải được cài đặt. ${error.message}`);
}

function saveControl(event) {
  const control = event.target;
  if (!settings || !Object.hasOwn(settings, control.name)) return;
  if (control.name === 'engine' || control.name === 'outboundEngine') updateEngine();
  const value = control.type === 'checkbox' ? control.checked : control.value.trim();
  settings = { ...settings, [control.name]: value };
  const snapshot = settings;
  writes = writes.then(() => chrome.storage.local.set({ [SETTINGS_KEY]: snapshot }))
    .then(() => showStatus('Đã lưu cài đặt.'))
    .catch(error => showStatus(`Không lưu được cài đặt. ${error.message}`));
}

// The master switch is associated with the form but sits in the header.
document.addEventListener('change', event => {
  if (event.target.form === form) saveControl(event);
});
form.addEventListener('submit', event => event.preventDefault());

document.getElementById('export').addEventListener('click', async () => {
  try {
    const json = await exportHarvestedJson();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'doubao-ui-harvest.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showStatus(`Đã xuất ${Object.keys(JSON.parse(json)).length} chuỗi giao diện.`);
  } catch (error) {
    showStatus(`Không xuất được JSON. ${error.message}`);
  }
});

document.getElementById('clear').addEventListener('click', async () => {
  try {
    const reply = await chrome.runtime.sendMessage({ type: 'CLEAR_UI_CACHE' });
    if (!reply?.ok) throw new Error(reply?.error || 'Không kết nối được với bộ dịch.');
    showStatus('Đã xóa bộ nhớ đệm giao diện.');
  } catch (error) {
    showStatus(`Không xóa được bộ nhớ đệm. ${error.message}`);
  }
});
