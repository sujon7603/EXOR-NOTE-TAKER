const { app, BrowserWindow, ipcMain, dialog, Menu, Tray } = require("electron");
app.disableHardwareAcceleration();

const path = require("node:path");
const fs = require("node:fs");
const notesFilePath = path.join(app.getPath("userData"), "notes.json");
const settingsFilePath = path.join(app.getPath("userData"), "settings.json");
console.log(notesFilePath);
const PDFDocument = require("pdfkit");

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      
    },
    
    
  });
  win.loadFile("index.html");
  // For tray menu
  win.on("close", (event) => {
    event.preventDefault(); // stop the window from closing immediately
    win.hide(); // hide the window instead of closing it
  });
}
// System Tray
let tray = null;

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  // App Menu
  const menuTemplate = [
    {
      label: "File",
      submenu: [
        {
          label: "New Note",
          accelerator: "CmdOrCtrl+N",
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) {
              win.webContents.send("menu-new-note");
            }
          },
        },
        {
          label: "Open Note",
          accelerator: "CmdOrCtrl+O",
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) {
              win.webContents.send("menu-open-file");
            }
          },
        },
        {
          label: "Save",
          accelerator: "CmdOrCtrl+S",
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) {
              win.webContents.send("menu-save");
            }
          },
        },
        {
          label: "Save As",
          accelerator: "CmdOrCtrl+Shift+S",
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) {
              win.webContents.send("menu-save-as");
            }
          },
        },
        {
          label: "Print",
          accelerator: "CmdOrCtrl+P",
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) {
              win.webContents.send("menu-print");
            }
          },
        },
        {
          type: "separator",
        },
        {
          label: "Quit",
          accelerator: "CmdOrCtrl+Q",
          click: () => {
            app.quit();
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);

  // create Tray icon
  try {
    tray = new Tray(path.join(__dirname, "tray-icon.png"));
  } catch (error) {
    console.error("Error creating tray icon:", error);
  }
  const trayMenu = Menu.buildFromTemplate([
    {
      label: "Show App",
      click: () => {
        const win = BrowserWindow.getAllWindows()[0];
        if (win) {
          win.show();
        }
      },
    },
    {
      label: "Quit",
      click: () => app.quit(),
    },
  ]);
  tray.setToolTip("Quick Note Taker");
  tray.setContextMenu(trayMenu);

  // Double -click tray icon to show window
  tray.on("double-click", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isVisible()) {
        win.hide();
      } else {
        win.show();
      }
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
// =========================
// Helper Functions
// =========================

function readNotes() {
  try {
    if (!fs.existsSync(notesFilePath)) return [];

    return JSON.parse(fs.readFileSync(notesFilePath, "utf8"));
  } catch {
    return [];
  }
}

function writeNotes(notes) {
  fs.writeFileSync(notesFilePath, JSON.stringify(notes, null, 2), "utf8");
}

function readsettings() {
  if (!fs.existsSync(settingsFilePath)) {
    return { fontSize: "14px", theme: "light" };
  }

  const raw = fs.readFileSync(settingsFilePath, "utf8");
  return JSON.parse(raw);
}

function writeSettings(settings) {
  fs.writeFileSync(settingsFilePath, JSON.stringify(settings, null, 2), "utf8");
}

// =================HANDLERS====================

// save note
ipcMain.handle("save-note", async (event, text) => {
  const filepath = path.join(app.getPath("documents"), "sujonNote.txt");
  fs.writeFileSync(filepath, text, "utf-8");
  return { success: true };
});
// Smart save note
ipcMain.handle("smart-save", async (event, text, filePath) => {
  const targetPath =
    filePath || path.join(app.getPath("documents"), "sujonNote.txt");
  fs.writeFileSync(targetPath, text, "utf-8");
  return { success: true, filePath: targetPath };
});

// load note
ipcMain.handle("load-note", async () => {
  const filePath = path.join(app.getPath("documents"), "sujonNote.txt");
  if (fs.existsSync(filePath)) {
    return fs.readFileSync(filePath, "utf-8");
  }
  return "";
});

// Delete Notes Upgraded
ipcMain.handle("delete-notes", async (event, id) => {
  const notes = readNotes();

  const index = notes.findIndex(n => n.id === id);

  if (index !== -1) {
    notes[index].deleted = true;
    notes[index].deletedAt = new Date().toISOString();

    writeNotes(notes);
  }

  return { success: true };
});

// Get Trash Notes
ipcMain.handle("get-trash-notes", async () => {
  const notes = readNotes();
  return notes.filter(note => note.deleted);
});

//Restore Note
ipcMain.handle("restore-note", async (event, id) => {
  const notes = readNotes();

  const index = notes.findIndex(n => n.id === id);

  if (index !== -1) {
    notes[index].deleted = false;
    delete notes[index].deletedAt;

    writeNotes(notes);

    return { success: true };
  }

  return { success: false };
});

//Permanent Delete
ipcMain.handle("permanently-delete-note", async (event, id) => {
  const notes = readNotes();

  const filtered = notes.filter(n => n.id !== id);

  writeNotes(filtered);

  return { success: true };
});

// Save As
ipcMain.handle("save-as", async (event, text) => {
  const result = await dialog.showSaveDialog({
    defaultPath: "Note.txt",
    filters: [{ name: "text Files", extensions: ["txt"] }],
  });

  if (result.canceled) {
    return { success: false };
  }

  fs.writeFileSync(result.filePath, text, "utf-8");
  return { success: true, filePath: result.filePath };
});

// Print Note
ipcMain.handle("print-note", async () => {
  const win = BrowserWindow.getFocusedWindow();

  if (!win) {
    return { success: false };
  }

  win.webContents.print(
    {
      silent: false,
      printBackground: true,
    },
    (success, errorType) => {
      if (!success) {
        dialog.showMessageBox(win, {
          type: "warning",
          title: "Printer Not Available",
          message: "No printer is connected.",
          detail: "Please connect a printer first and try again."
        });

        console.error("Print failed:", errorType);
      }
    }
  );

  return { success: true };
});

//New Note Handler
ipcMain.handle("new-note", async (event) => {
  const result = await dialog.showMessageBox({
    type: "warning",
    buttons: ["Discard Changes", "Cancel"],
    defaultId: 1,
    title: "unsaved changes",
    message:
      "You have unsaved changes. Do you want to discard them and create a new note?",
  });
  // result.reponse == 0 means user clicked 'Discard Changes'
  return { confirmed: result.response === 0 };
});

// Open File Handler
ipcMain.handle("open-file", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [{ name: "text Files", extensions: ["txt"] }],
  });

  if (result.canceled) {
    return { success: false };
  }

  const filePath = result.filePaths[0];
  const content = fs.readFileSync(filePath, "utf-8");
  return { success: true, content, filePath };
});

// JSON FILE
// Get all Notes
ipcMain.handle("get-notes", async () => {
  const notes = readNotes();

  return notes.filter(note => !note.deleted);
});

// save a note(Create & Update)
ipcMain.handle("save-note-json", async (event, note) => {
  const notes = readNotes();
  const index = notes.findIndex((n) => n.id === note.id);
  const now = new Date().toISOString();

  if (index === -1) {
    notes.push({ ...note, createdAt: now, updatedAt: now });
  } else {
    notes[index] = { ...notes[index], ...note, updatedAt: now };
  }

  writeNotes(notes);
  return { success: true };
});

// Get settings
ipcMain.handle("get-settings", async () => {
  return readsettings();
});
// Save settings
ipcMain.handle("save-settings", async (event, settings) => {
  const current = readsettings();
  const updated = { ...current, ...settings };
  writeSettings(updated);
  return { success: true };
});

//Toggle pin
ipcMain.handle("toggle-pin", async (event, id) => {
  const notes = readNotes();
  const index = notes.findIndex((n) => n.id === id);
  if (index !== -1) {
    notes[index].pinned = !notes[index].pinned;
    writeNotes(notes);
    return { success: true, pinned: notes[index].pinned };
  }
  return { success: false };
});

// Export PDF
ipcMain.handle("export-pdf", async (event, noteData) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: "Export Note as PDF",
    defaultPath: `${noteData.title}.pdf`,
    filters: [{ name: "PDF Files", extensions: ["pdf"] }],
  });

  if (canceled || !filePath) {
    return { success: false };
  }

  const doc = new PDFDocument();

  const stream = fs.createWriteStream(filePath);

  doc.pipe(stream);

  doc.fontSize(20).text(noteData.title, {
    align: "center",
  });

  doc.moveDown();
  if (noteData.category) {
    doc.fontSize(12).text(`Category: ${noteData.category}`);
    doc.moveDown();
  }

  doc.fontSize(14).text(noteData.content);

  doc.end();

  return new Promise((resolve) => {
    stream.on("finish", () => {
      resolve({
        success: true,
        filePath,
      });
    });
  });
});
