const navItems = document.querySelectorAll(".nav-item[data-view]");
const views = document.querySelectorAll(".app-view");
const mobileMenu = document.getElementById("mobileMenu");
const sidebar = document.getElementById("sidebar");
let noticeTimer;

function showNotice(message) {
  let notice = document.getElementById("appNotice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "appNotice";
    notice.className = "app-notice";
    notice.setAttribute("role", "status");
    document.body.appendChild(notice);
  }
  notice.textContent = message;
  notice.classList.add("visible");
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => notice.classList.remove("visible"), 3500);
}

function openView(viewName, updateHistory = true) {
  if (!document.getElementById(`view-${viewName}`)) return;
  views.forEach((view) => view.classList.toggle("active", view.id === `view-${viewName}`));
  navItems.forEach((item) => item.classList.toggle("active", item.dataset.view === viewName));
  sidebar.classList.remove("open");
  if (updateHistory && window.location.hash !== `#${viewName}`) {
    window.history.pushState({ viewName }, "", `#${viewName}`);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

navItems.forEach((item) => item.addEventListener("click", () => openView(item.dataset.view)));
document.querySelectorAll("[data-open-view]").forEach((button) => {
  button.addEventListener("click", () => openView(button.dataset.openView));
});
window.addEventListener("popstate", () => openView(window.location.hash.slice(1) || "home", false));
if (window.location.hash) openView(window.location.hash.slice(1), false);

mobileMenu.addEventListener("click", () => sidebar.classList.toggle("open"));

document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat("en", {
  weekday: "long",
  day: "numeric",
  month: "long"
}).format(new Date());

const globalSearch = document.getElementById("globalSearch");
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    globalSearch.focus();
  }
});

globalSearch.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  const query = globalSearch.value.trim().toLowerCase();
  if (!query) return;
  const match = [...navItems].find((item) => item.textContent.trim().toLowerCase().includes(query));
  if (match) {
    openView(match.dataset.view);
    globalSearch.value = "";
    return;
  }
  const conversation = [...document.querySelectorAll(".conversation-list button")].find((item) =>
    item.textContent.toLowerCase().includes(query)
  );
  if (conversation) {
    conversation.click();
    globalSearch.value = "";
    return;
  }
  const file = libraryDocuments.find((entry) => entry.name.toLowerCase().includes(query));
  if (file) {
    openView("documents");
    librarySearch.value = query;
    renderLibraryDocuments();
    globalSearch.value = "";
    return;
  }
  showNotice("No matching workspace or recent conversation was found.");
});

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileKey(file) {
  return `${file.webkitRelativePath || file.name}:${file.size}:${file.lastModified}`;
}

function openDocumentDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(new Error("This browser does not support local document storage."));
  }
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open("nlux359-documents", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("documents", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local document storage."));
  });
}

function persistFiles(files, source) {
  if (!files.length) return Promise.resolve();
  return openDocumentDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("documents", "readwrite");
    const store = transaction.objectStore("documents");
    files.forEach((file) => store.put({
      id: fileKey(file),
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      lastModified: file.lastModified,
      addedAt: Date.now(),
      source,
      blob: file
    }));
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not save files locally."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Saving files was cancelled."));
    };
  }));
}

function readPersistedFiles() {
  return openDocumentDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("documents", "readonly");
    const request = transaction.objectStore("documents").getAll();
    request.onsuccess = () => {
      database.close();
      resolve(request.result);
    };
    request.onerror = () => {
      database.close();
      reject(request.error || new Error("Could not read the document library."));
    };
  }));
}

function deletePersistedFile(id) {
  return openDocumentDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("documents", "readwrite");
    transaction.objectStore("documents").delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not remove this document."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Removing this document was cancelled."));
    };
  }));
}

const libraryInput = document.getElementById("libraryFiles");
const libraryDropzone = document.getElementById("libraryDropzone");
const librarySearch = document.getElementById("librarySearch");
const libraryFileList = document.getElementById("libraryFileList");
const libraryCount = document.getElementById("libraryCount");
let libraryDocuments = [];

function fileFromLibrary(entry) {
  return new File([entry.blob], entry.name, {
    type: entry.type,
    lastModified: entry.lastModified
  });
}

function renderLibraryDocuments() {
  const query = librarySearch.value.trim().toLowerCase();
  const filtered = libraryDocuments.filter((entry) =>
    `${entry.name} ${entry.type}`.toLowerCase().includes(query)
  );
  libraryCount.textContent = `${filtered.length} of ${libraryDocuments.length} file${libraryDocuments.length === 1 ? "" : "s"}`;
  libraryFileList.replaceChildren();

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "library-empty";
    empty.textContent = libraryDocuments.length
      ? "No files match your search."
      : "Your library is empty. Add files above to keep them available on this device.";
    libraryFileList.appendChild(empty);
    return;
  }

  filtered.forEach((entry) => {
    const row = document.createElement("article");
    row.className = "uploaded-file library-file";
    const icon = document.createElement("span");
    icon.className = "file-icon";
    icon.textContent = entry.type.startsWith("image/") ? "▧" : "▤";
    const info = document.createElement("div");
    info.className = "uploaded-file-info";
    const name = document.createElement("b");
    name.textContent = entry.name;
    const detail = document.createElement("small");
    const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(entry.addedAt);
    detail.textContent = `${formatFileSize(entry.size)} · ${entry.type} · Added ${date}`;
    info.append(name, detail);

    const actions = document.createElement("div");
    actions.className = "library-file-actions";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "file-action";
    open.textContent = "Open";
    open.addEventListener("click", () => {
      const url = URL.createObjectURL(entry.blob);
      const opened = window.open(url, "_blank");
      if (!opened) showNotice("Your browser blocked the new tab. Use Download instead.");
      if (opened) opened.opener = null;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
    const download = document.createElement("button");
    download.type = "button";
    download.className = "file-action";
    download.textContent = "Download";
    download.addEventListener("click", () => {
      const url = URL.createObjectURL(entry.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = entry.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
    const attach = document.createElement("button");
    attach.type = "button";
    attach.className = "file-action";
    attach.textContent = "Use in Search";
    attach.addEventListener("click", () => {
      const file = fileFromLibrary(entry);
      if (!selectedChatFiles.some((selected) => fileKey(selected) === entry.id)) {
        selectedChatFiles.push(file);
      }
      renderChatAttachments();
      openView("search");
    });
    actions.append(open, download, attach);

    if (entry.type.startsWith("image/") || /\.(pdf|txt|md|csv|doc|docx|rtf)$/i.test(entry.name)) {
      const vision = document.createElement("button");
      vision.type = "button";
      vision.className = "file-action";
      vision.textContent = "Open in Vision";
      vision.addEventListener("click", () => {
        openView("vision");
        addVisionFiles([fileFromLibrary(entry)]);
      });
      actions.appendChild(vision);
    }

    if (/\.(csv|tsv|json)$/i.test(entry.name)) {
      const analyze = document.createElement("button");
      analyze.type = "button";
      analyze.className = "file-action";
      analyze.textContent = "Load dataset";
      analyze.addEventListener("click", () => {
        openView("data");
        addDataFiles([fileFromLibrary(entry)]);
      });
      actions.appendChild(analyze);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-file";
    remove.setAttribute("aria-label", `Delete ${entry.name} from this device`);
    remove.textContent = "×";
    remove.addEventListener("click", async () => {
      try {
        await deletePersistedFile(entry.id);
        libraryDocuments = libraryDocuments.filter((document) => document.id !== entry.id);
        renderLibraryDocuments();
      } catch (error) {
        showNotice(`Could not delete ${entry.name}: ${error.message}`);
      }
    });
    row.append(icon, info, actions, remove);
    libraryFileList.appendChild(row);
  });
}

async function refreshLibrary() {
  libraryDocuments = (await readPersistedFiles()).sort((first, second) => second.addedAt - first.addedAt);
  renderLibraryDocuments();
}

async function saveFilesAndRefresh(files, source) {
  await persistFiles(files, source);
  if (!files.length) return true;
  try {
    await refreshLibrary();
    return true;
  } catch (error) {
    showNotice(`Files were saved, but the library could not refresh: ${error.message}`);
    return false;
  }
}

async function addToLibrary(files) {
  const existing = new Set(libraryDocuments.map((entry) => entry.id));
  const additions = files.filter((file) => !existing.has(fileKey(file)));
  if (!additions.length) return;
  try {
    const refreshed = await saveFilesAndRefresh(additions, "Document Library");
    if (refreshed) showNotice(`${additions.length} file${additions.length === 1 ? "" : "s"} saved to this device.`);
  } catch (error) {
    showNotice(`Could not save files locally: ${error.message}`);
  }
}

function connectDropzone(input, dropzone, onFiles) {
  input.addEventListener("change", () => {
    onFiles([...input.files]);
    input.value = "";
  });
  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.remove("dragging");
    });
  });
  dropzone.addEventListener("drop", (event) => onFiles([...event.dataTransfer.files]));
}

connectDropzone(libraryInput, libraryDropzone, addToLibrary);
librarySearch.addEventListener("input", renderLibraryDocuments);
refreshLibrary().catch((error) => {
  showNotice(`Document library could not be opened: ${error.message}`);
});

const chatInput = document.getElementById("chatInput");
const chatMessages = document.getElementById("chatMessages");
const chatFilesInput = document.getElementById("chatFiles");
const chatAttachments = document.getElementById("chatAttachments");
let selectedChatFiles = [];
let chatPending = false;

function renderChatAttachments() {
  chatAttachments.replaceChildren();
  selectedChatFiles.forEach((file, index) => {
    const chip = document.createElement("span");
    chip.className = "attachment-chip";
    chip.title = `${file.name} (${formatFileSize(file.size)})`;
    chip.textContent = file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      selectedChatFiles.splice(index, 1);
      renderChatAttachments();
    });
    chip.appendChild(remove);
    chatAttachments.appendChild(chip);
  });
}

document.getElementById("attachChatFiles").addEventListener("click", () => chatFilesInput.click());
chatFilesInput.addEventListener("change", async () => {
  const additions = [...chatFilesInput.files];
  const existing = new Set(selectedChatFiles.map(fileKey));
  const newFiles = additions.filter((file) => !existing.has(fileKey(file)));
  selectedChatFiles.push(...newFiles);
  chatFilesInput.value = "";
  renderChatAttachments();
  try {
    await saveFilesAndRefresh(newFiles, "Search");
  } catch (error) {
    showNotice(`Files are attached for this session but could not be saved to your library: ${error.message}`);
  }
});

function sendChat() {
  if (chatPending) return;
  const message = chatInput.value.trim();
  if (!message && selectedChatFiles.length === 0) return;
  const empty = chatMessages.querySelector(".empty-chat");
  if (empty) empty.remove();

  const user = document.createElement("div");
  user.className = "user-message";
  user.textContent = message || "Please review these attached files.";
  if (selectedChatFiles.length) {
    const fileList = document.createElement("small");
    fileList.className = "message-files";
    fileList.textContent = `Attached: ${selectedChatFiles.map((file) => file.name).join(", ")}`;
    user.appendChild(fileList);
  }
  chatMessages.appendChild(user);
  chatInput.value = "";
  selectedChatFiles = [];
  renderChatAttachments();

  const response = document.createElement("div");
  response.className = "ai-message";
  chatMessages.appendChild(response);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  const attachments = [...selectedChatFiles];
  if (!cloudSession || !cloudConfig) {
    response.textContent = "Connect and sign in to your account in Settings to use OpenAI. Your message has not been sent.";
    selectedChatFiles = [];
    renderChatAttachments();
    return;
  }
  response.textContent = "Thinking…";
  chatPending = true;
  document.getElementById("chatSend").disabled = true;
  sendMessageToAi(message, attachments, response).finally(() => {
    chatPending = false;
    document.getElementById("chatSend").disabled = false;
  });
}

async function sendMessageToAi(message, attachments, responseElement) {
  try {
    await ensureValidCloudSession();
    let remainingContext = 3500;
    const fileContext = [];
    for (const file of attachments) {
      if (remainingContext > 0 && /\.(txt|md|csv|tsv|json)$/i.test(file.name) && file.size <= 12000) {
        const content = (await file.text()).slice(0, remainingContext);
        fileContext.push(`\n\n--- ${file.name} ---\n${content}`);
        remainingContext -= content.length;
      } else {
        fileContext.push(`\n\n[${file.name} is attached but this demo cannot extract its content.]`);
      }
    }
    const fullMessage = `${(message || "Please review the attached files.").slice(0, 8000)}${fileContext.join("")}`;
    const result = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cloudSession.access_token}`
      },
      body: JSON.stringify({ message: fullMessage })
    });
    const payload = await result.json();
    if (!result.ok) throw new Error(payload.error || "The AI request failed.");
    responseElement.textContent = payload.answer;
  } catch (error) {
    responseElement.textContent = error.message || "The AI request failed. Please try again.";
  } finally {
    selectedChatFiles = [];
    renderChatAttachments();
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
}

document.getElementById("chatSend").addEventListener("click", sendChat);
chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendChat();
  }
});

document.getElementById("clearChat").addEventListener("click", () => {
  chatMessages.replaceChildren();
  const empty = document.createElement("div");
  empty.className = "empty-chat";
  empty.innerHTML = '<div class="large-orb">N</div><h2>What would you like to know?</h2><p>Ask a question, attach a document or explore a topic.</p>';
  chatMessages.appendChild(empty);
  chatInput.value = "";
  selectedChatFiles = [];
  renderChatAttachments();
  chatInput.focus();
});

document.getElementById("voiceInput").addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showNotice("Voice input is not supported by this browser.");
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.onresult = (event) => {
    chatInput.value = `${chatInput.value}${chatInput.value ? " " : ""}${event.results[0][0].transcript}`;
    chatInput.focus();
  };
  recognition.onerror = (event) => showNotice(`Voice input failed: ${event.error}.`);
  recognition.start();
});

const visionInput = document.getElementById("visionFiles");
const visionDropzone = document.getElementById("visionDropzone");
const visionFileList = document.getElementById("visionFileList");
const visionFiles = [];

function renderVisionFiles() {
  visionFileList.replaceChildren();
  visionFiles.forEach((entry, index) => {
    const row = document.createElement("article");
    row.className = "uploaded-file";
    const icon = document.createElement("span");
    icon.className = "file-icon";
    icon.textContent = entry.file.type.startsWith("image/") ? "▧" : "▤";
    if (entry.previewUrl && entry.file.type.startsWith("image/")) {
      const image = document.createElement("img");
      image.className = "file-thumbnail";
      image.src = entry.previewUrl;
      image.alt = `Preview of ${entry.file.name}`;
      row.appendChild(image);
    } else {
      row.appendChild(icon);
    }

    const info = document.createElement("div");
    info.className = "uploaded-file-info";
    const name = document.createElement("b");
    name.textContent = entry.file.name;
    const detail = document.createElement("small");
    detail.textContent = `${formatFileSize(entry.file.size)} · ${entry.file.type || "Document"}`;
    info.append(name, detail);
    if (entry.previewUrl && entry.file.type === "application/pdf") {
      const preview = document.createElement("a");
      preview.href = entry.previewUrl;
      preview.target = "_blank";
      preview.rel = "noopener";
      preview.textContent = "Open PDF";
      preview.className = "file-preview-link";
      info.appendChild(preview);
    }
    if (entry.textPreview) {
      const preview = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Preview text";
      const content = document.createElement("pre");
      content.textContent = entry.textPreview;
      preview.append(summary, content);
      info.appendChild(preview);
    }
    if (entry.previewError) {
      const error = document.createElement("small");
      error.className = "file-error";
      error.textContent = entry.previewError;
      info.appendChild(error);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-file";
    remove.setAttribute("aria-label", `Remove ${entry.file.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      visionFiles.splice(index, 1);
      renderVisionFiles();
    });
    row.append(info, remove);
    visionFileList.appendChild(row);
  });
  if (visionFiles.length) {
    const count = document.createElement("p");
    count.className = "upload-count";
    count.textContent = `${visionFiles.length} file${visionFiles.length === 1 ? "" : "s"} selected. Copies are saved in your local document library.`;
    visionFileList.prepend(count);
  }
}

async function addVisionFiles(files) {
  const existing = new Set(visionFiles.map((entry) => fileKey(entry.file)));
  const supported = files.filter((file) =>
    file.type.startsWith("image/") ||
    /\.(pdf|txt|md|csv|doc|docx|rtf)$/i.test(file.name)
  );
  if (supported.length !== files.length) {
    showNotice("Some files were skipped. Vision supports images, PDF, text, CSV, and common document files.");
  }
  const addedFiles = [];
  for (const file of supported) {
    if (existing.has(fileKey(file))) continue;
    existing.add(fileKey(file));
    addedFiles.push(file);
    const entry = { file, previewUrl: null, textPreview: "", previewError: "" };
    if (file.type.startsWith("image/") || file.type === "application/pdf") {
      entry.previewUrl = URL.createObjectURL(file);
    } else if (/\.(txt|md|csv)$/i.test(file.name)) {
      try {
        entry.textPreview = (await file.text()).slice(0, 4000);
      } catch {
        entry.previewError = "Could not read a local preview for this file.";
      }
    }
    visionFiles.push(entry);
  }
  renderVisionFiles();
  try {
    await saveFilesAndRefresh(addedFiles, "Vision");
  } catch (error) {
    showNotice(`Files are available in Vision for this session but could not be saved to your library: ${error.message}`);
  }
}

connectDropzone(visionInput, visionDropzone, addVisionFiles);

function parseDelimitedText(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === delimiter) {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("Unclosed quoted field.");
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

const dataInput = document.getElementById("dataFiles");
const dataDropzone = document.getElementById("dataDropzone");
const dataFileList = document.getElementById("dataFileList");
const dataFiles = [];

function renderDataFiles() {
  dataFileList.replaceChildren();
  dataFiles.forEach((entry, index) => {
    const row = document.createElement("article");
    row.className = "uploaded-file data-file";
    const icon = document.createElement("span");
    icon.className = "file-icon";
    icon.textContent = entry.file.name.toLowerCase().endsWith(".json") ? "{}" : "▤";
    const info = document.createElement("div");
    info.className = "uploaded-file-info";
    const name = document.createElement("b");
    name.textContent = entry.file.name;
    const detail = document.createElement("small");
    detail.textContent = `${formatFileSize(entry.file.size)} · ${entry.status}`;
    info.append(name, detail);
    if (entry.error) {
      const error = document.createElement("small");
      error.className = "file-error";
      error.textContent = entry.error;
      info.appendChild(error);
    }
    if (entry.summary) {
      const summary = document.createElement("p");
      summary.className = "data-summary";
      summary.textContent = entry.summary;
      info.appendChild(summary);
      if (entry.preview.length) {
        const table = document.createElement("table");
        table.className = "data-preview";
        const head = document.createElement("thead");
        const headerRow = document.createElement("tr");
        entry.preview[0].forEach((value) => {
          const cell = document.createElement("th");
          cell.textContent = value;
          headerRow.appendChild(cell);
        });
        head.appendChild(headerRow);
        const body = document.createElement("tbody");
        entry.preview.slice(1, 4).forEach((values) => {
          const previewRow = document.createElement("tr");
          entry.preview[0].forEach((_, column) => {
            const cell = document.createElement("td");
            cell.textContent = values[column] || "";
            previewRow.appendChild(cell);
          });
          body.appendChild(previewRow);
        });
        table.append(head, body);
        info.appendChild(table);
      }
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-file";
    remove.setAttribute("aria-label", `Remove ${entry.file.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      dataFiles.splice(index, 1);
      renderDataFiles();
    });
    row.append(icon, info, remove);
    dataFileList.appendChild(row);
  });
  if (dataFiles.length) {
    const count = document.createElement("p");
    count.className = "upload-count";
    count.textContent = `${dataFiles.length} dataset${dataFiles.length === 1 ? "" : "s"} loaded locally.`;
    dataFileList.prepend(count);
  }
}

async function inspectDataFile(entry) {
  const extension = entry.file.name.split(".").pop().toLowerCase();
  const text = await entry.file.text();
  if (extension === "json") {
    const parsed = JSON.parse(text);
    const records = Array.isArray(parsed) ? parsed : [parsed];
    const columns = records.find((item) => item && typeof item === "object" && !Array.isArray(item));
    entry.preview = columns ? [Object.keys(columns), ...records.slice(0, 4).map((item) =>
      Object.keys(columns).map((key) => String(item?.[key] ?? ""))
    )] : [];
    entry.summary = `${records.length} record${records.length === 1 ? "" : "s"}${columns ? ` · ${Object.keys(columns).length} columns` : ""} · valid JSON`;
    entry.status = "Ready";
    return;
  }
  const delimiter = extension === "tsv" ? "\t" : ",";
  const rows = parseDelimitedText(text, delimiter);
  const columns = rows[0]?.length || 0;
  const dataRows = Math.max(0, rows.length - 1);
  entry.preview = rows.slice(0, 4);
  entry.summary = `${dataRows} data row${dataRows === 1 ? "" : "s"} · ${columns} column${columns === 1 ? "" : "s"}`;
  entry.status = "Ready";
}

async function addDataFiles(files) {
  const existing = new Set(dataFiles.map((entry) => fileKey(entry.file)));
  const supported = files.filter((file) => /\.(csv|tsv|json)$/i.test(file.name));
  if (supported.length !== files.length) {
    showNotice("Some files were skipped. Data Analytics supports CSV, TSV, and JSON datasets.");
  }
  const entries = supported.filter((file) => !existing.has(fileKey(file))).map((file) => ({
    file,
    status: "Reading…",
    error: "",
    summary: "",
    preview: []
  }));
  try {
    await saveFilesAndRefresh(entries.map((entry) => entry.file), "Data Analytics");
  } catch (error) {
    showNotice(`Datasets are available for this session but could not be saved to your library: ${error.message}`);
  }
  dataFiles.push(...entries);
  renderDataFiles();
  for (const entry of entries) {
    try {
      await inspectDataFile(entry);
    } catch (error) {
      entry.status = "Could not read";
      entry.error = error instanceof SyntaxError
        ? "Invalid JSON. Check the file syntax and try again."
        : `Could not parse this file: ${error.message}`;
    }
    renderDataFiles();
  }
}

connectDropzone(dataInput, dataDropzone, addDataFiles);

document.querySelectorAll(".research-steps button").forEach((button, index, buttons) => {
  button.addEventListener("click", () => {
    buttons.forEach((step) => {
      step.classList.remove("active");
      step.removeAttribute("aria-current");
      step.querySelector("span")?.remove();
    });
    button.classList.add("active");
    button.setAttribute("aria-current", "step");
    const indicator = document.createElement("span");
    indicator.textContent = "✓";
    button.appendChild(indicator);
    const editor = document.querySelector(".research-editor");
    const label = editor.querySelector("small");
    const headings = ["RESEARCH QUESTION", "DISCOVER SOURCES", "COMPARE EVIDENCE", "GENERATE REPORT"];
    label.textContent = headings[index];
  });
});

document.querySelectorAll(".code-panel aside button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".code-panel aside button").forEach((file) => file.classList.remove("active"));
    button.classList.add("active");
    const code = document.querySelector(".code-panel pre code");
    code.textContent = button.textContent.trim() === "README.md"
      ? "1  # Code workspace\n2\n3  Select a file to view its contents."
      : '1  def analyse_data(values):\n2      return {\n3          "count": len(values),\n4          "total": sum(values),\n5      }';
  });
});

const APP_STATE_KEY = "nlux359-workspace-state";
const CLOUD_SESSION_KEY = "nlux359-auth-session";
let cloudConfig = null;
let cloudSession = null;
let cloudSyncTimer;

function setCloudStatus(message) {
  document.getElementById("cloudStatus").textContent = message;
}

function cloudHeaders(accessToken = cloudSession?.access_token) {
  return {
    apikey: cloudConfig.supabaseAnonKey,
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json"
  };
}

function saveCloudSession(session) {
  cloudSession = {
    ...session,
    expires_at: session.expires_at || Math.floor(Date.now() / 1000) + session.expires_in
  };
  localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(cloudSession));
  updateAccountControls();
}

function updateAccountControls() {
  const signedIn = Boolean(cloudSession?.access_token);
  document.getElementById("authForm").hidden = !cloudConfig || signedIn;
  document.getElementById("signOutButton").hidden = !signedIn;
  if (signedIn) {
    document.getElementById("authEmail").value = cloudSession.user?.email || "";
    setCloudStatus(`Cloud connected · Signed in as ${cloudSession.user?.email || "your account"}`);
  } else if (cloudConfig) {
    setCloudStatus("Cloud ready · Sign in or create an account to sync your workspace.");
  }
}

async function ensureValidCloudSession() {
  if (!cloudSession?.access_token || !cloudConfig) throw new Error("Sign in to your account to continue.");
  if (cloudSession.expires_at > Math.floor(Date.now() / 1000) + 60) return;
  const response = await fetch(`${cloudConfig.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: cloudHeaders(cloudConfig.supabaseAnonKey),
    body: JSON.stringify({ refresh_token: cloudSession.refresh_token })
  });
  const payload = await response.json();
  if (!response.ok) {
    localStorage.removeItem(CLOUD_SESSION_KEY);
    cloudSession = null;
    updateAccountControls();
    throw new Error("Your session expired. Sign in again.");
  }
  saveCloudSession(payload);
}

async function syncWorkspaceToCloud() {
  if (!cloudConfig || !cloudSession) return;
  try {
    await ensureValidCloudSession();
    const response = await fetch(`${cloudConfig.supabaseUrl}/rest/v1/workspace_data?on_conflict=user_id`, {
      method: "POST",
      headers: { ...cloudHeaders(), Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        user_id: cloudSession.user.id,
        data: appState,
        updated_at: new Date().toISOString()
      })
    });
    if (!response.ok) {
      const payload = await response.json();
      throw new Error(payload.message || payload.error || "Database sync failed.");
    }
    setCloudStatus(`Cloud connected · Last synced ${new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date())}`);
  } catch (error) {
    setCloudStatus(`Cloud sync failed: ${error.message}`);
  }
}

function scheduleCloudSync() {
  if (!cloudConfig || !cloudSession) return;
  window.clearTimeout(cloudSyncTimer);
  cloudSyncTimer = window.setTimeout(syncWorkspaceToCloud, 500);
}

async function loadCloudWorkspace() {
  await ensureValidCloudSession();
  const query = new URLSearchParams({ user_id: `eq.${cloudSession.user.id}`, select: "data,updated_at" });
  const response = await fetch(`${cloudConfig.supabaseUrl}/rest/v1/workspace_data?${query}`, {
    headers: cloudHeaders()
  });
  const rows = await response.json();
  if (!response.ok) throw new Error(rows.message || "Could not load cloud workspace data.");
  if (!rows.length) {
    await syncWorkspaceToCloud();
    return;
  }
  const remoteState = rows[0].data;
  if ((remoteState.updatedAt || 0) > (appState.updatedAt || 0)) {
    appState = remoteState;
    localStorage.setItem(APP_STATE_KEY, JSON.stringify(appState));
    window.location.reload();
  } else {
    await syncWorkspaceToCloud();
  }
}

async function authenticate(mode) {
  if (!cloudConfig) {
    showNotice("Cloud services are not configured on this deployment yet.");
    return;
  }
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const url = mode === "signup"
    ? `${cloudConfig.supabaseUrl}/auth/v1/signup`
    : `${cloudConfig.supabaseUrl}/auth/v1/token?grant_type=password`;
  setCloudStatus(mode === "signup" ? "Creating your account…" : "Signing in…");
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: cloudHeaders(cloudConfig.supabaseAnonKey),
      body: JSON.stringify({ email, password })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.msg || payload.message || payload.error_description || payload.error || "Authentication failed.");
    if (!payload.access_token) {
      setCloudStatus("Check your email to confirm your new account, then sign in.");
      return;
    }
    saveCloudSession(payload);
    await loadCloudWorkspace();
    showNotice("Signed in. Your workspace is syncing.");
  } catch (error) {
    setCloudStatus(error.message);
  }
}

async function initializeCloud() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("Cloud configuration endpoint is unavailable.");
    const config = await response.json();
    if (!config.configured) {
      document.getElementById("authForm").hidden = true;
      setCloudStatus("Local mode · Add Vercel and Supabase settings to enable cloud accounts and sync.");
      return;
    }
    cloudConfig = config;
    const savedSession = localStorage.getItem(CLOUD_SESSION_KEY);
    if (savedSession) {
      try {
        cloudSession = JSON.parse(savedSession);
        await ensureValidCloudSession();
        await loadCloudWorkspace();
      } catch {
        cloudSession = null;
        localStorage.removeItem(CLOUD_SESSION_KEY);
      }
    }
    updateAccountControls();
  } catch {
    document.getElementById("authForm").hidden = true;
    setCloudStatus("Local mode · Start the app on a configured Vercel deployment to enable cloud services.");
  }
}

document.getElementById("authForm").addEventListener("submit", (event) => {
  event.preventDefault();
  authenticate("signin");
});
document.getElementById("signUpButton").addEventListener("click", () => authenticate("signup"));
document.getElementById("signOutButton").addEventListener("click", async () => {
  try {
    if (cloudSession && cloudConfig) {
      await fetch(`${cloudConfig.supabaseUrl}/auth/v1/logout`, {
        method: "POST",
        headers: cloudHeaders()
      });
    }
    cloudSession = null;
    localStorage.removeItem(CLOUD_SESSION_KEY);
    updateAccountControls();
    showNotice("Signed out. Your local workspace data remains on this device.");
  } catch (error) {
    showNotice(`Could not sign out: ${error.message}`);
  }
});

function readAppState() {
  try {
    const saved = JSON.parse(localStorage.getItem(APP_STATE_KEY) || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch (error) {
    showNotice(`Saved workspace data could not be read: ${error.message}`);
    return {};
  }
}

let appState = readAppState();

function saveAppState() {
  try {
    appState.updatedAt = Date.now();
    localStorage.setItem(APP_STATE_KEY, JSON.stringify(appState));
    scheduleCloudSync();
    return true;
  } catch (error) {
    showNotice(`Could not save this change in your browser: ${error.message}`);
    return false;
  }
}

function setProfileName(name) {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return;
  appState.name = cleanName;
  saveAppState();
  document.querySelector(".welcome-row h1").textContent = `Good morning, ${cleanName.split(/\s+/)[0]}.`;
  document.querySelector(".profile-mini b").textContent = cleanName;
  document.getElementById("settingsName").textContent = `${cleanName} ›`;
}

if (appState.name) setProfileName(appState.name);

function loadGoalState() {
  const completed = new Set(Array.isArray(appState.completedGoals)
    ? appState.completedGoals
    : ["Finish research notes", "Complete calculus quiz"]);
  document.querySelectorAll(".goal-item").forEach((goal) => {
    const done = completed.has(goal.dataset.goal);
    goal.classList.toggle("complete", done);
    goal.querySelector("span").textContent = done ? "✓" : "○";
    goal.querySelector("small").textContent = done ? "Done" : "To do";
  });
  const total = document.querySelectorAll(".goal-item").length;
  const count = completed.size;
  document.getElementById("goalPercent").textContent = String(count);
  document.querySelector(".goal-ring span").textContent = `of ${total} goals`;
  document.querySelector(".goal-ring").style.background =
    `conic-gradient(var(--blue) 0 ${total ? (count / total) * 100 : 0}%, rgba(170,184,208,.1) 0 100%)`;
}

loadGoalState();
document.querySelectorAll(".goal-item").forEach((goal) => {
  goal.addEventListener("click", () => {
    const completed = new Set(Array.isArray(appState.completedGoals)
      ? appState.completedGoals
      : ["Finish research notes", "Complete calculus quiz"]);
    if (completed.has(goal.dataset.goal)) completed.delete(goal.dataset.goal);
    else completed.add(goal.dataset.goal);
    appState.completedGoals = [...completed];
    if (saveAppState()) loadGoalState();
  });
});
document.getElementById("resetGoals").addEventListener("click", () => {
  appState.completedGoals = [];
  if (saveAppState()) loadGoalState();
});

const researchQuestion = document.getElementById("researchQuestion");
const researchObjectives = document.getElementById("researchObjectives");
const researchStatus = document.getElementById("researchStatus");
const researchStepHeadings = ["RESEARCH QUESTION", "DISCOVER SOURCES", "COMPARE EVIDENCE", "GENERATE REPORT"];
const researchSteps = [...document.querySelectorAll(".research-steps button")];
let researchStep = 0;

if (appState.research) {
  researchQuestion.value = appState.research.question;
  researchObjectives.value = appState.research.objectives;
  researchStep = appState.research.step || 0;
  researchSteps[researchStep]?.click();
}

function saveResearchDraft() {
  appState.research = {
    question: researchQuestion.value.trim(),
    objectives: researchObjectives.value.trim(),
    step: researchStep,
    updatedAt: Date.now()
  };
  if (saveAppState()) {
    researchStatus.textContent = `Draft saved on this device at ${new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date())}.`;
  }
}

document.getElementById("saveResearch").addEventListener("click", saveResearchDraft);
document.getElementById("newResearch").addEventListener("click", () => {
  if ((researchQuestion.value.trim() || researchObjectives.value.trim()) &&
      !window.confirm("Start a new research draft? Save the current draft first if you want to keep it.")) return;
  researchQuestion.value = "";
  researchObjectives.value = "";
  researchStep = 0;
  researchSteps[0].click();
  researchStatus.textContent = "New draft. Add your research question and objectives.";
  researchQuestion.focus();
});
document.getElementById("continueResearch").addEventListener("click", () => {
  if (!researchQuestion.value.trim()) {
    researchStatus.textContent = "Add a research question before continuing.";
    researchQuestion.focus();
    return;
  }
  researchStep = Math.min(researchStep + 1, researchSteps.length - 1);
  researchSteps[researchStep].click();
  saveResearchDraft();
  researchStatus.textContent = researchStep === 1
    ? "Research plan saved. Source discovery needs a connected research provider."
    : `${researchStepHeadings[researchStep]} selected. Your draft is saved locally.`;
});
researchSteps.forEach((step, index) => {
  step.addEventListener("click", () => {
    researchStep = index;
    document.querySelector(".research-editor > small").textContent = researchStepHeadings[index];
  });
});

const learningProgress = appState.learningProgress && typeof appState.learningProgress === "object" && !Array.isArray(appState.learningProgress)
  ? appState.learningProgress
  : {};
const customSubjects = Array.isArray(appState.customSubjects) ? appState.customSubjects.filter((subject) => typeof subject === "string") : [];
const lessonContent = {
  "Calculus and Functions": {
    title: "Differentiation: the power rule",
    body: "For f(x) = xⁿ, the derivative is f′(x) = n·xⁿ⁻¹. For example, the derivative of x³ is 3x².",
    question: "What is the derivative of x⁴?",
    answer: "4x³"
  },
  "Electricity and Magnetism": {
    title: "Ohm’s law",
    body: "For a steady current through a conductor, voltage V equals current I multiplied by resistance R: V = I × R.",
    question: "What voltage is across a 2 Ω resistor carrying 3 A?",
    answer: "6 V"
  },
  "Algorithms and Data": {
    title: "Binary search",
    body: "Binary search works on sorted data. Each comparison discards half the remaining search range, giving O(log n) time.",
    question: "Must the collection be sorted before binary search?",
    answer: "Yes"
  }
};

function renderLearningProgress() {
  document.querySelectorAll(".subject-card").forEach((card) => {
    const subject = card.dataset.subject;
    const percent = Math.min(100, Math.max(0, learningProgress[subject] ?? Number(card.querySelector("b").textContent.match(/\d+/)[0])));
    card.querySelector(".progress i").style.width = `${percent}%`;
    card.querySelector("b").textContent = `${percent}% complete`;
  });
}

renderLearningProgress();
function addSubjectCard(subject) {
  const card = document.createElement("article");
  card.className = "subject-card";
  card.dataset.subject = subject;
  const icon = document.createElement("span");
  icon.className = "subject-icon blue";
  icon.textContent = subject.slice(0, 1).toUpperCase();
  const category = document.createElement("small");
  category.textContent = "MY SUBJECT";
  const heading = document.createElement("h2");
  heading.textContent = subject;
  const description = document.createElement("p");
  description.textContent = "Personal study";
  const progress = document.createElement("div");
  progress.className = "progress";
  const bar = document.createElement("i");
  bar.style.width = `${learningProgress[subject] || 0}%`;
  progress.appendChild(bar);
  const percent = document.createElement("b");
  percent.textContent = `${learningProgress[subject] || 0}% complete`;
  const continueButton = document.createElement("button");
  continueButton.type = "button";
  continueButton.className = "subject-continue";
  continueButton.textContent = "Continue lesson";
  card.append(icon, category, heading, description, progress, percent, continueButton);
  document.querySelector(".learning-grid").appendChild(card);
}

customSubjects.forEach(addSubjectCard);
document.getElementById("exploreSubjects").addEventListener("click", () => {
  const subject = window.prompt("Add a subject to your learning centre:");
  if (!subject?.trim()) return;
  const name = subject.trim().slice(0, 80);
  if ([...document.querySelectorAll(".subject-card")].some((card) => card.dataset.subject.toLowerCase() === name.toLowerCase())) {
    showNotice("That subject is already in your learning centre.");
    return;
  }
  customSubjects.push(name);
  appState.customSubjects = customSubjects;
  if (saveAppState()) addSubjectCard(name);
});

document.querySelector(".learning-grid").addEventListener("click", (event) => {
  const button = event.target.closest(".subject-continue");
  if (!button) return;
    const card = button.closest(".subject-card");
    const lesson = lessonContent[card.dataset.subject] || {
      title: `Introduction to ${card.dataset.subject}`,
      body: "Write down one key idea you want to understand. Use your own notes to check your answer.",
      question: "Type READY to record that you reviewed your notes.",
      answer: "READY"
    };
    const panel = document.getElementById("lessonPanel");
    panel.replaceChildren();
    const title = document.createElement("h2");
    title.textContent = lesson.title;
    const body = document.createElement("p");
    body.textContent = lesson.body;
    const form = document.createElement("form");
    const label = document.createElement("label");
    label.textContent = lesson.question;
    const answer = document.createElement("input");
    answer.type = "text";
    answer.required = true;
    answer.setAttribute("aria-label", "Your answer");
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.textContent = "Check answer";
    const result = document.createElement("p");
    result.setAttribute("aria-live", "polite");
    form.append(label, answer, submit, result);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const correct = answer.value.trim().toLowerCase().replace(/\s/g, "") === lesson.answer.toLowerCase().replace(/\s/g, "");
      result.textContent = correct ? "Correct. Lesson progress saved." : `Not quite. Review the explanation and try again.`;
      if (correct) {
        learningProgress[card.dataset.subject] = Math.min(100, (learningProgress[card.dataset.subject] ?? Number(card.querySelector("b").textContent.match(/\d+/)[0])) + 5);
        appState.learningProgress = learningProgress;
        if (saveAppState()) renderLearningProgress();
      }
    });
    panel.append(title, body, form);
    panel.hidden = false;
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    answer.focus();
});

function saveDownload(name, contents, type) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function escapeXml(text) {
  return text.replace(/[<>&"']/g, (character) => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;"
  })[character]);
}

document.querySelectorAll("[data-create]").forEach((button) => {
  button.addEventListener("click", async () => {
    const kind = button.dataset.create;
    const title = window.prompt("Name your file:", kind === "data" ? "New chart data" : `My ${kind}`);
    if (!title?.trim()) return;
    const base = title.trim().replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80);
    const date = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date());
    let filename;
    let content;
    let type;
    if (kind === "document") {
      filename = `${base}.md`;
      content = `# ${title.trim()}\n\n_Date: ${date}_\n\n## Overview\n\nWrite your summary here.\n\n## Key points\n\n- \n- \n- \n\n## Next steps\n\n- \n`;
      type = "text/markdown";
    } else if (kind === "presentation") {
      filename = `${base}-slides.md`;
      content = `# ${title.trim()}\n\n## 1. Introduction\n- Context\n- Objective\n\n## 2. Key insight\n- Evidence\n- Implications\n\n## 3. Recommendations\n- Action\n- Owner\n\n## 4. Conclusion\n- Takeaway\n`;
      type = "text/markdown";
    } else if (kind === "data") {
      filename = `${base}.csv`;
      content = "category,value\nExample A,0\nExample B,0\nExample C,0\n";
      type = "text/csv";
    } else {
      filename = `${base}.svg`;
      content = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g"><stop stop-color="#2878ff"/><stop offset="1" stop-color="#8757f5"/></linearGradient></defs><rect width="1200" height="800" fill="#0b1224"/><circle cx="600" cy="370" r="220" fill="url(#g)" opacity=".75"/><circle cx="600" cy="370" r="270" fill="none" stroke="#24d5d0" opacity=".6"/><text x="600" y="730" text-anchor="middle" fill="#f7f9ff" font-family="sans-serif" font-size="42">${escapeXml(title.trim())}</text></svg>`;
      type = "image/svg+xml";
    }
    saveDownload(filename, content, type);
    try {
      await addToLibrary([new File([content], filename, { type })]);
    } catch (error) {
      showNotice(`File downloaded, but could not be added to your library: ${error.message}`);
    }
  });
});

let projects = Array.isArray(appState.projects)
  ? appState.projects
    .filter((project) => project && typeof project.name === "string")
    .map((project) => ({
      id: String(project.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`),
      name: project.name,
      updatedAt: Number(project.updatedAt) || Date.now(),
      tasks: Array.isArray(project.tasks)
        ? project.tasks.filter((task) => task && typeof task.title === "string").map((task) => ({ title: task.title, done: Boolean(task.done) }))
        : []
    }))
  : [];

function renderProjects() {
  const list = document.getElementById("projectList");
  list.replaceChildren();
  if (!projects.length) {
    const empty = document.createElement("div");
    empty.className = "project-manager-empty";
    const heading = document.createElement("h2");
    heading.textContent = "Organise your work";
    const description = document.createElement("p");
    description.textContent = "Create a project, add tasks, and track progress. Projects are saved in this browser.";
    const create = document.createElement("button");
    create.type = "button";
    create.className = "new-button";
    create.textContent = "＋ Create your first project";
    create.addEventListener("click", createProject);
    empty.append(heading, description, create);
    list.appendChild(empty);
    return;
  }
  projects.forEach((project) => {
    const card = document.createElement("article");
    card.className = "project-entry";
    const heading = document.createElement("div");
    heading.className = "project-entry-heading";
    const title = document.createElement("h2");
    title.textContent = project.name;
    const date = document.createElement("small");
    date.textContent = `Updated ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(project.updatedAt)}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "project-delete";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      if (!window.confirm(`Delete "${project.name}" and its tasks?`)) return;
      projects = projects.filter((item) => item.id !== project.id);
      appState.projects = projects;
      if (saveAppState()) renderProjects();
    });
    heading.append(title, date, remove);
    const tasks = document.createElement("div");
    tasks.className = "project-tasks";
    project.tasks.forEach((task) => {
      const label = document.createElement("label");
      label.className = `project-task${task.done ? " done" : ""}`;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = task.done;
      checkbox.addEventListener("change", () => {
        task.done = checkbox.checked;
        project.updatedAt = Date.now();
        appState.projects = projects;
        if (saveAppState()) renderProjects();
      });
      const text = document.createElement("span");
      text.textContent = task.title;
      label.append(checkbox, text);
      tasks.appendChild(label);
    });
    const addTask = document.createElement("button");
    addTask.type = "button";
    addTask.className = "project-task-add";
    addTask.textContent = "＋ Add task";
    addTask.addEventListener("click", () => {
      const taskTitle = window.prompt("Task name:");
      if (!taskTitle?.trim()) return;
      project.tasks.push({ title: taskTitle.trim().slice(0, 120), done: false });
      project.updatedAt = Date.now();
      appState.projects = projects;
      if (saveAppState()) renderProjects();
    });
    card.append(heading, tasks, addTask);
    list.appendChild(card);
  });
  renderDashboardProjects();
}

function renderDashboardProjects() {
  if (!projects.length) return;
  const dashboard = document.querySelector(".projects-card");
  dashboard.querySelectorAll(".project-row").forEach((row) => row.remove());
  projects.slice(0, 2).forEach((project, index) => {
    const row = document.createElement("div");
    row.className = "project-row";
    const mark = document.createElement("span");
    mark.className = `project-mark ${index % 2 ? "cyan" : "purple"}`;
    mark.textContent = project.name.charAt(0).toUpperCase();
    const summary = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = project.name;
    const description = document.createElement("small");
    description.textContent = `${project.tasks.length} task${project.tasks.length === 1 ? "" : "s"}`;
    summary.append(name, description);
    const progress = document.createElement("div");
    progress.className = "progress";
    const bar = document.createElement("i");
    const completed = project.tasks.filter((task) => task.done).length;
    const percent = project.tasks.length ? Math.round((completed / project.tasks.length) * 100) : 0;
    bar.style.width = `${percent}%`;
    progress.appendChild(bar);
    const percentage = document.createElement("b");
    percentage.textContent = `${percent}%`;
    row.append(mark, summary, progress, percentage);
    dashboard.appendChild(row);
  });
}

function createProject() {
  const name = window.prompt("Project name:");
  if (!name?.trim()) return;
  projects.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: name.trim().slice(0, 100), updatedAt: Date.now(), tasks: [] });
  appState.projects = projects;
  if (saveAppState()) renderProjects();
}

document.getElementById("addProject").addEventListener("click", createProject);
renderProjects();

document.querySelectorAll("[data-setting]").forEach((button) => {
  button.addEventListener("click", () => {
    const type = button.dataset.setting;
    if (type === "name") {
      const value = window.prompt("What should we call you?", appState.name || "Alex Morgan");
      if (value) setProfileName(value);
    } else if (type === "language") {
      showNotice("The interface is currently available in English.");
    } else if (type === "privacy") {
      showNotice("Documents and workspace settings are stored only in this browser. Use Documents to remove saved files.");
    } else {
      showNotice("You are using the local demo. Subscription billing is not connected.");
    }
  });
});

document.querySelector(".profile-mini button").addEventListener("click", () => openView("settings"));
document.querySelector(".header-icon").addEventListener("click", () => showNotice("You’re all caught up."));
document.querySelector(".usage-button").addEventListener("click", () => showNotice("Usage limits are not connected in this local demo."));

document.querySelectorAll(".history-item").forEach((item) => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".history-item").forEach((historyItem) => historyItem.classList.remove("active"));
    item.classList.add("active");
    chatInput.value = `Continue exploring: ${item.querySelector("span").textContent}`;
    chatInput.focus();
  });
});
document.querySelectorAll(".conversation-list button").forEach((item) => {
  item.addEventListener("click", () => {
    const title = item.querySelector("b").textContent;
    chatInput.value = `Continue the conversation about ${title}`;
    openView("search");
    chatInput.focus();
  });
});

const labPanel = document.querySelector("#view-labs .placeholder-panel");
labPanel.innerHTML = '<span>⚗</span><h2>Ohm’s law laboratory</h2><p>Explore the relationship between voltage, current, and resistance.</p><div class="labs-calculator"><label>Current (amperes)<input id="labCurrent" type="number" min="0" step="any" value="2"></label><label>Resistance (ohms)<input id="labResistance" type="number" min="0" step="any" value="5"></label><button id="calculateVoltage" type="button">Calculate voltage</button><output id="labResult" aria-live="polite">Voltage = 10 V</output></div>';
document.getElementById("calculateVoltage").addEventListener("click", () => {
  const current = Number(document.getElementById("labCurrent").value);
  const resistance = Number(document.getElementById("labResistance").value);
  const result = document.getElementById("labResult");
  if (!Number.isFinite(current) || !Number.isFinite(resistance) || current < 0 || resistance < 0) {
    result.textContent = "Enter valid non-negative values.";
    return;
  }
  result.textContent = `Voltage = ${Number((current * resistance).toPrecision(6))} V`;
});

document.querySelectorAll(".card-heading button").forEach((button) => {
  if (button.dataset.openView) return;
  if (button.id === "resetGoals") return;
  button.addEventListener("click", () => showNotice("Activity charts show the current demo data."));
});

initializeCloud();
