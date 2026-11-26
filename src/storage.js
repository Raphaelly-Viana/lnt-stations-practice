const DB_NAME = "LNTStationsDB";
const DB_VERSION = 1;
// Available station folders.
const FOLDERS = [
  "Drawings & As-builts",
  "Before Changeover Photos",
  "New Photos",
  "PDFs to Complete",
  "Completed PDFs",
  "Site Visit"
];
// Open the local database.
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", {
          keyPath: "id",
          autoIncrement: true
        });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
// Execute a database operation safely.
async function updateFiles(operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("files", "readwrite");
    const store = transaction.objectStore("files");
    const request = store.getAll();
    let operationError = null;
    request.onsuccess = () => {
      try {
        operation(store, request.result);
      } catch (error) {
        operationError = error;
        transaction.abort();
      }
    };
    request.onerror = () => {
      operationError = request.error;
    };
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onabort = () => {
      db.close();
      reject(
        operationError ||
        transaction.error ||
        new Error("Database operation failed.")
      );
    };
  });
}
// Find a file within a specific station and folder.
function findFile(files, station, folder, fileName) {
  return files.find(
    file =>
      file.station === station &&
      file.folder === folder &&
      file.name === fileName
  );
}
// Check whether a file name already exists.
function fileExists(
  files,
  station,
  folder,
  fileName,
  excludedId = null
) {
  return files.some(
    file =>
      file.station === station &&
      file.folder === folder &&
      file.name.toLowerCase() === fileName.toLowerCase() &&
      file.id !== excludedId
  );
}
// Save a new file.
async function saveFile(station, folder, file) {
  return updateFiles((store, files) => {
    if (fileExists(files, station, folder, file.name)) {
      throw new Error("This file already exists.");
    }
    store.add({
      station,
      folder,
      name: file.name,
      size: file.size,
      type: file.type,
      content: file,
      date: new Date().toISOString()
    });
  });
}
// Retrieve files from a station folder.
async function getFiles(station, folder) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("files", "readonly");
    const store = transaction.objectStore("files");
    const request = store.getAll();
    let result = [];
    request.onsuccess = () => {
      result = request.result.filter(
        file =>
          file.station === station &&
          file.folder === folder
      );
    };
    transaction.oncomplete = () => {
      db.close();
      resolve(result);
    };
    transaction.onabort = () => {
      db.close();
      reject(
        transaction.error ||
        new Error("Unable to load files.")
      );
    };
  });
}
// Rename an existing file while preserving its extension.
async function renameFile(
  station,
  folder,
  oldName,
  newName
) {
  let cleanName = newName.trim();
  if (!cleanName) {
    throw new Error("File name cannot be empty.");
  }
  if (/[<>:"/\\|?*\x00-\x1F]/.test(cleanName)) {
    throw new Error("File name contains invalid characters.");
  }
  const extensionIndex = oldName.lastIndexOf(".");
  const extension =
    extensionIndex > 0
      ? oldName.substring(extensionIndex)
      : "";
  if (
    extension &&
    !cleanName.toLowerCase().endsWith(
      extension.toLowerCase()
    )
  ) {
    cleanName += extension;
  }
  return updateFiles((store, files) => {
    const original = findFile(
      files,
      station,
      folder,
      oldName
    );
    if (!original) {
      throw new Error("File not found.");
    }
    if (
      fileExists(
        files,
        station,
        folder,
        cleanName,
        original.id
      )
    ) {
      throw new Error("This file name already exists.");
    }
    // Preserve the file content and update its name.
    const renamedContent = new File(
      [original.content],
      cleanName,
      {
        type: original.type,
        lastModified:
          original.content.lastModified || Date.now()
      }
    );
    store.put({
      ...original,
      name: cleanName,
      content: renamedContent,
      modifiedDate: new Date().toISOString()
    });
  });
}
// Delete a file from a station folder.
async function deleteFile(station, folder, fileName) {
  return updateFiles((store, files) => {
    const original = findFile(
      files,
      station,
      folder,
      fileName
    );
    if (!original) {
      throw new Error("File not found.");
    }
    store.delete(original.id);
  });
}
// Move a file safely within the same station.
async function moveFile(
  station,
  sourceFolder,
  destinationFolder,
  fileName
) {
  if (!FOLDERS.includes(destinationFolder)) {
    throw new Error("Invalid destination folder.");
  }
  if (sourceFolder === destinationFolder) {
    throw new Error("Select a different folder.");
  }
  if (destinationFolder === "Completed PDFs") {
    throw new Error("Use Save & Complete to complete a PDF.");
  }
  if (sourceFolder === "Completed PDFs") {
    throw new Error("Completed PDFs cannot be moved.");
  }
  // Remove identical legacy duplicates first.
  await cleanDuplicateFiles();
  const sourceFiles = await getFiles(station, sourceFolder);
  const destinationFiles = await getFiles(
    station,
    destinationFolder
  );
  const matches = sourceFiles.filter(
    file => file.name === fileName
  );
  if (matches.length !== 1) {
    throw new Error(
      "File not found or conflicting duplicate records exist."
    );
  }
  const original = matches[0];
  const photoFolders = [
    "Before Changeover Photos",
    "New Photos",
    "Site Visit"
  ];
  const isPhoto = original.type?.startsWith("image/");
  const isPDF = original.type === "application/pdf";
  if (photoFolders.includes(destinationFolder) && !isPhoto) {
    throw new Error("Only photos are allowed in this folder.");
  }
  if (!photoFolders.includes(destinationFolder) && !isPDF) {
    throw new Error("Only PDFs are allowed in this folder.");
  }
  const existingFiles = destinationFiles.filter(
    file => file.name.toLowerCase() === fileName.toLowerCase()
  );
  if (existingFiles.length > 1) {
    throw new Error("Conflicting files exist in the destination.");
  }
  const existing = existingFiles[0];
  // Compare file contents before resolving a conflict.
  if (existing) {
    const identical = await haveSameContent(
      original.content,
      existing.content
    );
    if (!identical || JSON.stringify(original.pdfDraft || []) !== JSON.stringify(existing.pdfDraft || [])) {
      throw new Error(
        "A different file with the same name already exists. Rename the file before moving it."
      );
    }
    const confirmed = window.confirm(
      "An identical file already exists in the destination folder. Keep the destination copy and remove the original?"
    );
    if (!confirmed) return;
  }
  // Check that records have not changed during confirmation.
  function unchanged(current, previous) {
    return current &&
      current.id === previous.id &&
      current.station === previous.station &&
      current.folder === previous.folder &&
      current.name === previous.name &&
      current.size === previous.size &&
      current.type === previous.type &&
      current.date === previous.date &&
      current.modifiedDate === previous.modifiedDate;
  }
  // Complete the operation in a single transaction.
  return updateFiles((store, files) => {
    const current = findFile(
      files,
      station,
      sourceFolder,
      fileName
    );
    if (!unchanged(current, original)) {
      throw new Error("The original file has changed. Try again.");
    }
    const currentDestinations = files.filter(
      file =>
        file.station === station &&
        file.folder === destinationFolder &&
        file.name.toLowerCase() === fileName.toLowerCase()
    );
    if (existing) {
      if (
        currentDestinations.length !== 1 ||
        !unchanged(currentDestinations[0], existing)
      ) {
        throw new Error(
          "The destination file has changed. Try again."
        );
      }
      // Keep the verified destination copy.
      store.delete(current.id);
    } else {
      if (currentDestinations.length > 0) {
        throw new Error(
          "A file already exists in the destination."
        );
      }
      // Move the original record without creating a copy.
      store.put({
        ...current,
        folder: destinationFolder,
        modifiedDate: new Date().toISOString()
      });
    }
  });
}
// Save a completed PDF and remove the original atomically.
async function completePDF(
  station,
  originalName,
  completedFile
) {
  return updateFiles((store, files) => {
    const original = findFile(
      files,
      station,
      "PDFs to Complete",
      originalName
    );
    if (!original) {
      throw new Error("Original PDF not found.");
    }
    if (
      fileExists(
        files,
        station,
        "Completed PDFs",
        completedFile.name
      )
    ) {
      throw new Error("Completed PDF already exists.");
    }
    store.add({
      station,
      folder: "Completed PDFs",
      name: completedFile.name,
      size: completedFile.size,
      type: "application/pdf",
      content: completedFile,
      date: new Date().toISOString()
    });
    store.delete(original.id);
  });
}
export {
  openDatabase,
  saveFile,
  getFiles,
  completePDF,
  renameFile,
  deleteFile,
  moveFile
};
// Compare two files without relying only on their names.
async function haveSameContent(first, second) {
  if (first.size !== second.size) return false;
  const firstBytes = new Uint8Array(
    await first.arrayBuffer()
  );
  const secondBytes = new Uint8Array(
    await second.arrayBuffer()
  );
  return firstBytes.every(
    (byte, index) => byte === secondBytes[index]
  );
}
// Remove identical duplicate records within the same folder.
export async function cleanDuplicateFiles() {
  const db = await openDatabase();
  const records = await new Promise((resolve, reject) => {
    const transaction = db.transaction("files", "readonly");
    const request = transaction.objectStore("files").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).finally(() => db.close());
  const groups = new Map();
  const duplicatePairs = [];
  for (const file of records) {
    const key = JSON.stringify([
      file.station,
      file.folder,
      file.name,
      file.size,
      file.type
    ]);
    const candidates = groups.get(key) || [];
    let duplicate = false;
    for (const original of candidates) {
      if (
        original.content instanceof Blob &&
        file.content instanceof Blob &&
        JSON.stringify(original.pdfDraft || []) === JSON.stringify(file.pdfDraft || []) &&
        await haveSameContent(original.content, file.content)
      ) {
        duplicatePairs.push({
          original,
          duplicate: file
        });
        duplicate = true;
        break;
      }
    }
    if (!duplicate) {
      candidates.push(file);
      groups.set(key, candidates);
    }
  }
  let removed = 0;
  // Verify records have not changed before removing duplicates.
  await updateFiles((store, currentFiles) => {
    function unchanged(current, previous) {
      return current &&
        current.id === previous.id &&
        current.station === previous.station &&
        current.folder === previous.folder &&
        current.name === previous.name &&
        current.size === previous.size &&
        current.type === previous.type &&
        current.date === previous.date &&
        current.modifiedDate === previous.modifiedDate;
    }
    for (const pair of duplicatePairs) {
      const original = currentFiles.find(
        file => file.id === pair.original.id
      );
      const duplicate = currentFiles.find(
        file => file.id === pair.duplicate.id
      );
      if (
        unchanged(original, pair.original) &&
        unchanged(duplicate, pair.duplicate)
      ) {
        store.delete(duplicate.id);
        removed++;
      }
    }
  });
  console.info(
    `Duplicate cleanup completed: ${removed} duplicate(s) removed.`
  );
  return removed;
}

// Store editable annotations on the existing PDF record.
export async function savePDFDraft(station, name, annotations) {
  return updateFiles((store, files) => {
    const matches = files.filter(file => file.station === station &&
      file.folder === "PDFs to Complete" && file.name === name);
    if (matches.length !== 1) throw new Error("PDF not found or duplicate records exist.");
    store.put({ ...matches[0], pdfDraft: annotations, modifiedDate: new Date().toISOString() });
  });
}

// Restore annotations without changing the original PDF bytes.
export async function getPDFDraft(station, name) {
  const files = await getFiles(station, "PDFs to Complete");
  const file = files.find(item => item.name === name);
  if (!file) throw new Error("Original PDF not found.");
  return file.pdfDraft || [];
}