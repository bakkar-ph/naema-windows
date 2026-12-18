'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const fs = require('fs');
const path = require('path');
contextBridge.exposeInMainWorld('api', {
  state: () => ipcRenderer.invoke('state'),
  setSettings: (p) => ipcRenderer.invoke('settings:set', p),
  countries: () => ipcRenderer.invoke('countries'),
  info: () => ipcRenderer.invoke('app:info'),
  readData: (name) => fs.readFileSync(path.join(__dirname, 'data', String(name).replace(/[^a-zA-Z0-9._-]/g, '')), 'utf8'),
  lockPayload: () => ipcRenderer.invoke('lock:payload'),
  lockDone: () => ipcRenderer.send('lock:done'),
  lockSnooze: () => ipcRenderer.send('lock:snooze'),
  lockClose: () => ipcRenderer.send('lock:close'),
  popupClose: () => ipcRenderer.send('popup:close'),
  onPopup: (cb) => ipcRenderer.on('popup:data', (e, d) => cb(d)),
  onNav: (cb) => ipcRenderer.on('nav', (e, d) => cb(d)),
  testLock: () => ipcRenderer.send('app:test-lock'),
  testPopup: () => ipcRenderer.send('app:test-popup'),
  quit: () => ipcRenderer.send('app:quit'),
  adhanStatus: () => ipcRenderer.invoke('adhan:status'),
  adhanTestSrc: (kind) => ipcRenderer.invoke('adhan:testSrc', kind),
  audioDownloaded: (id) => ipcRenderer.invoke('audio:downloaded', id),
  audioFile: (id, s) => ipcRenderer.invoke('audio:file', id, s),
  audioDl: (id, s) => ipcRenderer.invoke('audio:dl', id, s),
  audioDlAll: (id) => ipcRenderer.invoke('audio:dlAll', id),
  audioCancel: (id) => ipcRenderer.invoke('audio:cancel', id),
  audioRm: (id, s) => ipcRenderer.invoke('audio:rm', id, s),
  onAudioProgress: (cb) => ipcRenderer.on('audio:progress', (e, d) => cb(d)),
  onAdhan: (cb) => ipcRenderer.on('adhan:play', (e, d) => cb(d)),
  onAudioStop: (cb) => ipcRenderer.on('audio:stop', () => cb()),
  asrStatus: () => ipcRenderer.invoke('asr:status'),
  asrDownload: () => ipcRenderer.invoke('asr:download'),
  asrDelete: () => ipcRenderer.invoke('asr:delete'),
  asrRecognize: (samples) => ipcRenderer.invoke('asr:recognize', samples),
  onAsrProgress: (cb) => ipcRenderer.on('asr:progress', (e, d) => cb(d)),
  dhikrChoices: () => ipcRenderer.invoke('dhikr:choices'),
  dhikrPreview: () => ipcRenderer.send('dhikr:preview')
});
