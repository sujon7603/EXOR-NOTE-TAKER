const { contextBridge, ipcRenderer} = require('electron');


contextBridge.exposeInMainWorld('electronAPI', {
  saveNote: (text) => ipcRenderer.invoke('save-note', text),
  loadNote: () => ipcRenderer.invoke('load-note'),
  deleteNote: (id) => ipcRenderer.invoke('delete-notes', id),
  saveAs: (text) => ipcRenderer.invoke('save-as', text),
  newNote: () => ipcRenderer.invoke('new-note'),
  openFile: () => ipcRenderer.invoke('open-file'),
  smartSave: (text, filePath) => ipcRenderer.invoke('smart-save', text, filePath), 
  onMenuAction: (channel, callback) => ipcRenderer.on(channel, callback),

  exportPDF: (noteData) => ipcRenderer.invoke('export-pdf', noteData),

  // JSON notes methods
  getNotes: () => ipcRenderer.invoke('get-notes'),
  saveNoteJson: (note) => ipcRenderer.invoke('save-note-json', note),

  // Settings methods
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  togglePin: (id) => ipcRenderer.invoke('toggle-pin', id)
});