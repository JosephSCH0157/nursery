import OBSWebSocket from 'obs-websocket-js';
import bridge from '../adapters/obsBridge.js';
import '../src/media/mic';
import { bindCameraUI } from '../src/media/camera-bridge';
import '../src/recording/local-auto';
import { appStore } from '../src/state/app-store';
import { setSettings } from '../recorders-core';
import { setObsStatus, setRecorderEnabled } from '../src/state/recorder-settings';
import { initRecorderBackends } from '../src/recording/registerRecorders';
import { isRecordingBusy, isSessionRecording } from '../src/recording/recorderRegistry';
import { initRecordingArmControl } from '../src/features/recording-arm-control';
import { wireRecordButtons } from '../src/ui/recordButtons';
import { initRecordingReadiness } from '../src/ui/recording-readiness';
import { initRecordingDestinationWarning } from '../src/ui/recording-destination-warning';
import { initObsRecordingFeedback } from '../src/ui/obs-recording-feedback';
import { bindObsStatusPills } from '../src/ui/obs-status-bind';

// This entry is bundled only by the dedicated loopback acceptance server.
// Authority/cloud modules are explicit synthetic substitutes in that server;
// recorder, device ownership, OBS protocol, finalization and file I/O are real.
window.OBSWebSocket = OBSWebSocket;
window.__tpStore = appStore;
appStore.set('autoRecord', false);
appStore.set('scrollMode', 'timed');
appStore.set('obsEnabled', false);
let directory = null;
let lastObsPath = null;
const shownFiles = new Set();
const objectUrls = [];
const byId = id => document.getElementById(id);
const message = text => { byId('notice').textContent = text; };
const run = fn => async () => { try { message(''); await fn(); } catch (error) { message(error?.message || 'The local operation failed. Check the recorder before retrying.'); } };
window.toast = text => message(text);

function protectedDirectory(handle) {
  return {
    name: handle.name, kind: 'directory',
    queryPermission: options => handle.queryPermission ? handle.queryPermission(options) : Promise.resolve('granted'),
    requestPermission: options => handle.requestPermission ? handle.requestPermission(options) : Promise.resolve('granted'),
    getFileHandle: async (name, options) => {
      if (options?.create) {
        try { await handle.getFileHandle(name); throw new Error('An existing recording has this name; it was not overwritten. Wait a second and retry the local save.'); }
        catch (error) { if (error?.name !== 'NotFoundError') throw error; }
      }
      return handle.getFileHandle(name, options);
    },
  };
}
async function setDirectory(handle) {
  if (isRecordingBusy()) throw new Error('Stop the current take before changing its folder.');
  if (!handle || handle.kind !== 'directory') throw new Error('Choose a recording directory.');
  directory = protectedDirectory(handle);
  byId('directoryStatus').textContent = handle.name;
  window.dispatchEvent(new Event('tp:recording-directory:changed'));
  await destination.refresh();
}
window.__tpRecDir = { init: async () => {}, get: () => directory, isManaged: () => true, localPersistenceExpected: () => true, managedHint: () => directory?.name || 'Choose a local acceptance folder' };

function addPlayback(file, label) {
  byId('emptyTakes')?.remove();
  const card = document.createElement('article');
  const title = document.createElement('h3'); title.textContent = label;
  const detail = document.createElement('p'); detail.textContent = `${file.name} · ${file.size.toLocaleString()} bytes`;
  const video = document.createElement('video'); video.controls = true; video.preload = 'metadata'; video.playsInline = true;
  const objectUrl = URL.createObjectURL(file); objectUrls.push(objectUrl); video.src = objectUrl;
  const status = document.createElement('p'); status.textContent = 'Press Play and listen to this take.';
  video.addEventListener('loadedmetadata', () => { status.textContent = 'Media opened. Press Play to verify picture and audible sound.'; });
  video.addEventListener('timeupdate', () => { if (video.currentTime > 0.1) status.textContent = 'Playback time is advancing. Audible quality still requires your acceptance.'; });
  video.addEventListener('error', () => { status.textContent = 'This browser cannot decode this file. Open the exact saved file in Windows/OBS and verify playback there; acceptance remains pending.'; });
  card.append(title, detail, video, status); byId('takes').prepend(card);
}
window.addEventListener('tp:recording:destination-status', event => {
  const detail = event.detail;
  if (detail?.configuredFolder?.state !== 'succeeded' || !detail.fileName || shownFiles.has(detail.fileName)) return;
  shownFiles.add(detail.fileName);
  void directory?.getFileHandle(detail.fileName).then(handle => handle.getFile()).then(file => {
    addPlayback(file, 'Core take saved locally');
    byId('localStatus').textContent = 'Local file closed successfully. Stop must release; another local take is available. Cloud ingestion is held.';
  }).catch(error => { shownFiles.delete(detail.fileName); message(error.message); });
});
window.addEventListener('tp:recording:obs-local-complete', event => {
  if (!event.detail?.stopped || !event.detail.outputPath) return;
  lastObsPath = event.detail.outputPath;
  byId('obsOutput').textContent = `OBS confirmed its output: ${lastObsPath}`;
  byId('obsFileStatus').textContent = 'Select this exact file below. OBS confirmation alone does not prove playback.';
});

setSettings({ mode: 'single', selected: ['core'], recordingMode: 'av' });
setRecorderEnabled('obs', false);
bridge.setArmed(false);
bridge.enableAutoReconnect(false);
bridge.on('connect', () => setObsStatus('connected'));
bridge.on('disconnect', () => setObsStatus('disconnected'));
bridge.on('error', () => setObsStatus('error', 'OBS connection or recording confirmation failed'));
bindCameraUI();
initRecorderBackends();
initRecordingArmControl();
initRecordingReadiness();
const destination = initRecordingDestinationWarning();
initObsRecordingFeedback();
bindObsStatusPills();
wireRecordButtons(appStore);

byId('pickDirectory').addEventListener('click', run(async () => {
  if (isRecordingBusy()) throw new Error('Stop the current take before choosing a folder.');
  if (!window.showDirectoryPicker) throw new Error('Use native Windows Chrome or Edge for local folder access.');
  const parent = await window.showDirectoryPicker({ id: 'forge-anvil-local-acceptance', mode: 'readwrite', startIn: 'videos' });
  const name = 'Anvil-acceptance-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomUUID().slice(0, 6);
  await setDirectory(await parent.getDirectoryHandle(name, { create: true }));
}));
byId('engine').addEventListener('change', run(async () => {
  if (isRecordingBusy()) { byId('engine').value = window.__tpRecordingArm.getSnapshot().configuration?.engine || 'core'; throw new Error('Stop before changing recording engines.'); }
  await window.__tpRecordingArm.disarm();
  const engine = byId('engine').value;
  setSettings({ mode: 'single', selected: [engine], recordingMode: 'av' });
  setRecorderEnabled('obs', engine === 'obs');
  appStore.set('obsEnabled', engine === 'obs');
  await destination.refresh();
}));
byId('micDeviceSel').addEventListener('change', run(async () => {
  if (isRecordingBusy()) throw new Error('Stop before changing the microphone.');
  await window.__tpRecordingArm.disarm();
  localStorage.setItem('tp_mic_device_v1', byId('micDeviceSel').value);
}));
// Use the visible selections when the owner arms, including stale cached IDs
// from a previous local session. This changes only fixture-origin UI settings.
byId('armRecordingBtn').addEventListener('click', () => {
  if (byId('engine').value === 'core' && !isRecordingBusy()) {
    localStorage.setItem('tp_mic_device_v1', byId('micDeviceSel').value);
    localStorage.setItem('tp_camera_device_v1', byId('camDevice').value);
  }
}, { capture: true });
byId('connectObs').addEventListener('click', run(async () => {
  if (byId('engine').value !== 'obs') throw new Error('Select the OBS engine first.');
  if (isRecordingBusy()) throw new Error('Stop the current take before reconnecting OBS.');
  const password = byId('obsPassword').value; byId('obsPassword').value = '';
  bridge.configure({ url: 'ws://127.0.0.1:4455', password });
  setObsStatus('connecting');
  // The real Arm controller owns arming and verifies authenticated OBS readiness.
  const result = await window.__tpRecordingArm.arm();
  if (!result.ok || !bridge.isConnected()) { setObsStatus('error', 'Connection not confirmed'); throw new Error('OBS connection was not confirmed. Check its WebSocket server and password.'); }
}));
byId('openObsOutput').addEventListener('change', run(async () => {
  const file = byId('openObsOutput').files?.[0]; if (!file) return;
  if (!lastObsPath) throw new Error('Confirm an OBS Stop and output path before selecting its file.');
  const expectedName = lastObsPath.replaceAll('\\', '/').split('/').at(-1);
  if (file.name !== expectedName || file.size === 0) throw new Error('Select the non-empty file at the exact path reported by OBS.');
  addPlayback(file, 'Owner-selected OBS output');
  byId('obsFileStatus').textContent = 'The selected file exists and its name matches OBS. Confirm its folder and audible playback; the browser does not expose its full Windows path.';
}));
// The browser requires preventDefault to warn before leaving an active capture.
// eslint-disable-next-line no-restricted-syntax
window.addEventListener('beforeunload', event => { if (isRecordingBusy()) { event.preventDefault(); event.returnValue = ''; } });
window.__anvilLocalAcceptance = { setDirectory, isRecordingBusy, isSessionRecording, cloudHeld: true, syntheticContext: true };
window.__anvilAcceptanceReady = true;
fetch('/health').then(response => response.json()).then(value => { byId('buildIdentity').textContent = `Development build ${value.head.slice(0, 12)}.`; }).catch(() => {});
