window.addEventListener("DOMContentLoaded", async () => {
  const textarea = document.getElementById("note");
  const titleInput = document.getElementById("note-title");
  const saveBtn = document.getElementById("save");
  const saveAsBtn = document.getElementById("save-as");
  const openFileBtn = document.getElementById("open-file");
  const newNoteBtn = document.getElementById("new-note");
  const statusEl = document.getElementById("save_status");
  const deleteBtn = document.getElementById("delete");
  const noteList = document.getElementById("note-list");
  const fontincreaseBtn = document.getElementById("font-increase");
  const fontDecreaseBtn = document.getElementById("font-decrease");
  const darkModeBtn = document.getElementById("dark-mode-toggle");
  const searchInput = document.getElementById("search");
  const categoryInput = document.getElementById("note-category");
  const categoryFilterEl = document.getElementById("category-filter");
  const exportPdfBtn = document.getElementById("export-pdf");
  const boldBtn = document.getElementById("bold-btn");
  const italicBtn = document.getElementById("italic-btn");
  const underlineBtn = document.getElementById("underline-btn");
  const trashBtn = document.getElementById("trash-btn");

  // State
  let notes = [];
  let currentNoteId = null;
  let lastSavedContent = "";
  let debounceTimer = null;
  let currentSearchQuery = "";
  // Font  size contriol
  let currentFontSize = 16; // default font size in pixels
  let isDarkMode = false; // Track dark mode state

  function getCategoryColor(category) {
    if (!category) return "#888888";
    let hash = 0;
    for (let i = 0; i < category.length; i++) {
      hash = category.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 60%, 40%)`;
  }

  function applyFontSize(size) {
    const parsedSize =
      typeof size === "string" ? parseInt(size, 10) : Number(size);
    const normalized = Number.isFinite(parsedSize) ? parsedSize : 16;
    currentFontSize = Math.min(32, Math.max(10, normalized));
    textarea.style.fontSize = `${currentFontSize}px`;
  }
  fontincreaseBtn.addEventListener("click", async () => {
    applyFontSize(currentFontSize + 2);
    await window.electronAPI.saveSettings({
      fontSize: currentFontSize,
    });
  });
  fontDecreaseBtn.addEventListener("click", async () => {
    applyFontSize(currentFontSize - 2);
    await window.electronAPI.saveSettings({
      fontSize: currentFontSize,
    });
  });

  function applyDarkMode(enabled) {
    isDarkMode = enabled;
    if (enabled) {
      document.body.classList.add("dark-mode");
      darkModeBtn.textContent = "☀️ Light Mode";
    } else {
      document.body.classList.remove("dark-mode");
      darkModeBtn.textContent = "🌙 Dark Mode";
    }
  }
  darkModeBtn.addEventListener("click", async () => {
    applyDarkMode(!isDarkMode);
    await window.electronAPI.saveSettings({
      darkMode: isDarkMode,
    });
  });

  // update word & character count
  function updateWordCount() {
    const text = textarea.innerText;
    const characterCount = text.length;
    const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
    const wordCountEl = document.getElementById("word-count");
    wordCountEl.textContent = `Words: ${words} | Characters: ${characterCount}`;
  }

  // Render the note list in the sidebar
  function renderNoteList(filter = currentSearchQuery) {
    noteList.innerHTML = "";
    const categoryFilter = categoryFilterEl.value;

    const query = String(filter ?? "")
      .trim()
      .toLowerCase();
    currentSearchQuery = query;

    const activeNotes = notes.filter((note) => !note.deleted);

    let filtered = activeNotes;

if (query) {
  filtered = filtered.filter(
    (n) =>
      String(n.title ?? "").toLowerCase().includes(query) ||
      String(n.content ?? "").toLowerCase().includes(query)
  );
}

if (categoryFilter) {
  filtered = filtered.filter(
    (n) => n.category === categoryFilter
  );
}
    filtered.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
    filtered.forEach((note) => {
      const ispinned = note.pinned || false;
      const categoryColor = getCategoryColor(note.category);
      const badgeHtml = note.category
        ? `<span class="category-badge" style="background:${categoryColor}">${note.category}</span>`
        : "";

      const item = document.createElement("div");
      item.className =
        "note-item" + (note.id === currentNoteId ? " active" : "");
      item.innerHTML = `
            <button class="note-item-delete" data-id="${note.id}">x</button>
            <button class="note-item-pin" data-id="${note.id}">${ispinned ? "📌" : "📍"}</button>
            <div class="note-item-title">${note.pinned ? "📌 " : ""}${note.title || "Untitled"}</div>
            <div class="note-item-date">${new Date(note.updatedAt).toLocaleDateString()}</div>
            ${badgeHtml}
      `;
      // Click Note to open it
      item.addEventListener("click", async (e) => {
        if (e.target.classList.contains("note-item-delete")) return;
        await switchNote(note.id);
      });
      // Delete Button
      item
        .querySelector(".note-item-delete")
        .addEventListener("click", async (e) => {
          e.stopPropagation();
          await deleteNote(note.id);
        });
      // Pin Button
      item
        .querySelector(".note-item-pin")
        .addEventListener("click", async (e) => {
          e.stopPropagation();
          const result = await window.electronAPI.togglePin(note.id);
          if (result.success) {
            const index = notes.findIndex((n) => n.id === note.id);
            if (index !== -1) {
              notes[index].pinned = result.pinned;
              renderNoteList(searchInput.value);
            }
          }
        });
      noteList.appendChild(item);
    });
    updateCategoryFilter();
  }

  function updateCategoryFilter() {
    const currentValue = categoryFilterEl.value;
    const categories = [
      ...new Set(notes.map((n) => n.category).filter(Boolean)),
    ];

    categoryFilterEl.innerHTML = '<option value="">All Categories</option>';
    categories.forEach((cat) => {
      const option = document.createElement("option");
      option.value = cat;
      option.textContent = cat;
      if (cat === currentValue) option.selected = true;
      categoryFilterEl.appendChild(option);
    });
  }

  categoryFilterEl.addEventListener("change", () => {
    renderNoteList(searchInput.value);
  });

  searchInput.addEventListener("input", () => {
    renderNoteList(searchInput.value);
  });
  async function switchNote(id) {
    if (textarea.innerHTML !== lastSavedContent) {
      const result = await window.electronAPI.newNote();
      if (!result.confirmed) return;
    }

    // load the selected note
    const note = notes.find((n) => n.id === id);
    if (!note) return;

    currentNoteId = note.id;
    titleInput.value = note.title || "";
    textarea.innerHTML = note.content || "";
    categoryInput.value = note.category || "";
    updateWordCount();
    lastSavedContent = note.content || "";
    statusEl.textContent = "";

    renderNoteList();
  }

  async function saveCurrentNote() {
    if (!currentNoteId) return;
    const note = {
      id: currentNoteId,
      title: titleInput.value || "Untitled",
      content: textarea.innerHTML,
      category: categoryInput.value.trim() || "",
    };
    await window.electronAPI.saveNoteJson(note);
    lastSavedContent = textarea.innerHTML;
    const index = notes.findIndex((n) => n.id === currentNoteId);
    if (index !== -1) {
      notes[index] = {
        ...notes[index],
        ...note,
        updatedAt: new Date().toISOString(),
      };
    }
    renderNoteList(searchInput.value);
    statusEl.textContent = `Saved at ${new Date().toLocaleDateString()}`;
  }
 async function deleteNote(id) {
  const result = await window.electronAPI.newNote();

  if (!result.confirmed) return;

  await window.electronAPI.deleteNote(id);

  const note = notes.find((n) => n.id === id);

  if (note) {
    note.deleted = true;
  }

  if (currentNoteId === id) {
    currentNoteId = null;
    titleInput.value = "";
    textarea.innerHTML = "";
    categoryInput.value = "";
    lastSavedContent = "";
  }

  renderNoteList();

  statusEl.textContent = "Moved to Trash";
}

  // Load saved note on startup
  notes = await window.electronAPI.getNotes();
  const settings = await window.electronAPI.getSettings();
  applyFontSize(settings.fontSize || 16);
  applyDarkMode(settings.darkMode || false);

 if (notes.length === 0) {
  const newNote = {
    id: Date.now().toString(),
    title: "Untitled",
    content: "",
    pinned: false,
  };

  await window.electronAPI.saveNoteJson(newNote);

  notes.push(newNote);

  currentNoteId = newNote.id;
} else {
  await switchNote(notes[0].id);
}
  renderNoteList();

  let currentFilePath = null;
  let lastSavedText = "";

  // Manual save
  saveBtn.addEventListener("click", async () => {
    await saveCurrentNote();

    // show native notification
    new Notification("Note Saved", {
      body: `"${titleInput.value || "Untitled"}" has been saved successfully.`,
    });
  });

  // Auto Save
  // let debounceTimer;

  async function autoSave() {
    const currentText = textarea.innerHTML;
    if (currentText === lastSavedText) {
      if (statusEl) statusEl.textContent = "No changes - already saved";
      return;
    }
    try {
      await window.electronAPI.saveNote(currentText);
      lastSavedText = currentText;
      const now = new Date().toLocaleTimeString();
      if (statusEl) statusEl.textContent = `auto-saved at ${now}`;
    } catch (err) {
      console.error("Auto save failed:", err);
      if (statusEl) statusEl.textContent = "auto save error - check console";
    }
  }

  // Debounce: save 5 seconds after user stops typing
  textarea.addEventListener("input", () => {
    updateWordCount();
    statusEl.textContent = " unsaved changes...";
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(saveCurrentNote, 5000);
  });
  titleInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(saveCurrentNote, 5000);
  });

  // Delete file
  deleteBtn.addEventListener("click", async () => {
    if (confirm("Really delete all notes? this cant be undone!")) {
      try {
        await window.electronAPI.deleteNote();
        textarea.innerHTML = "";
        lastSavedText = "";
        statusEl.textContent = "All notes deleted";
        statusEl.style.color = "red";
      } catch (err) {
        alert("Delete Failed");
      }
    }
  });

  // Save As
  saveAsBtn.addEventListener("click", async () => {
    const result = await window.electronAPI.saveAs(textarea.innerHTML);
    if (result.success) {
      lastSavedText = textarea.innerHTML;
      currentFilePath = result.filePath;
      statusEl.textContent = `Saved to ${result.filePath}`;
    } else {
      statusEl.textContent = "Saved As cancelled";
    }
  });

  // New Note
  newNoteBtn.addEventListener("click", async () => {
    // If no changes since last save, just clear the textarea
    if (textarea.innerHTML === lastSavedContent) {
      const result = await window.electronAPI.newNote();
      if (!result.confirmed) return;
    }
    //Create a new note object
    const newNote = {
      id: Date.now().toString(),
      title: "Untitled",
      content: "",
      pinned: false,
      createdAt: new Date().toLocaleDateString(),
      updatedAt: new Date().toISOString(),
    };
    await window.electronAPI.saveNoteJson(newNote);
    notes.unshift(newNote);
    currentNoteId = newNote.id;
    titleInput.value = "";
    ((textarea.innerHTML = ""), (lastSavedContent = ""), renderNoteList());
    titleInput.focus();
    statusEl.textContent = "New Note Created";
  });

  // Open File
  openFileBtn.addEventListener("click", async () => {
    const result = await window.electronAPI.openFile();
    if (result.success) {
      textarea.innerHTML = result.content;
      lastSavedText = result.content;
      currentFilePath = result.filePath;
      statusEl.textContent = `opened ${result.filePath}`;
    } else {
      statusEl.textContent = "Open cancelled";
    }
  });

  // Menu action listeners
  window.electronAPI.onMenuAction("menu-new-note", async () => {
    newNoteBtn.click();
  });
  window.electronAPI.onMenuAction("menu-open-file", async () => {
    openFileBtn.click();
  });
  window.electronAPI.onMenuAction("menu-save", async () => {
    saveBtn.click();
  });
  window.electronAPI.onMenuAction("menu-save-as", async () => {
    saveAsBtn.click();
  });

  // Export PDF
  exportPdfBtn.addEventListener("click", async () => {
    const noteData = {
      title: titleInput.value || "Untitled",
      category: categoryInput.value || "",
      content: textarea.innerHTML,
    };

    const result = await window.electronAPI.exportPDF(noteData);

    if (result.success) {
      statusEl.textContent = "PDF exported successfully";
    } else {
      statusEl.textContent = "PDF export cancelled";
    }
  });

  //  Text Design Buttons

  boldBtn.addEventListener("click", () => {
    document.execCommand("bold");
  });

  italicBtn.addEventListener("click", () => {
    document.execCommand("italic");
  });

  underlineBtn.addEventListener("click", () => {
    document.execCommand("underline");
  });

  // =====================
// Trash Bin
// =====================

if (trashBtn) {
  trashBtn.addEventListener("click", async () => {
    const trashNotes = await window.electronAPI.getTrashNotes();

    noteList.innerHTML = "";

    if (trashNotes.length === 0) {
      noteList.innerHTML = "<p>No notes in trash</p>";
      return;
    }

    trashNotes.forEach((note) => {
      const item = document.createElement("div");

      item.className = "note-item";

      item.innerHTML = `
        <div class="note-item-title">
          ${note.title || "Untitled"}
        </div>

        <button class="restore-btn">
          Restore
        </button>

        <button class="delete-forever-btn">
          Delete Forever
        </button>
      `;

      item
        .querySelector(".restore-btn")
        .addEventListener("click", async () => {
          await window.electronAPI.restoreNote(note.id);

          notes = await window.electronAPI.getNotes();

          renderNoteList();

          statusEl.textContent = "Note Restored";
        });

      item
        .querySelector(".delete-forever-btn")
        .addEventListener("click", async () => {
          const ok = confirm(
            "Permanently delete this note?"
          );

          if (!ok) return;

          await window.electronAPI.permanentlyDeleteNote(
            note.id
          );

          item.remove();

          statusEl.textContent =
            "Note permanently deleted";
        });

      noteList.appendChild(item);
    });
  });
}

  window.electronAPI.onMenuAction("menu-print", async () => {
    await window.electronAPI.printNote();
  });
});
