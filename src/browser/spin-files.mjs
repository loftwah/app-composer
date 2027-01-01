const maxFiles = 400;

/** @param {FileSystemFileEntry} entry @returns {Promise<File>} */
function readEntryFile(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

/** @param {FileSystemDirectoryReader} reader @returns {Promise<FileSystemEntry[]>} */
function readBatch(reader) {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

/** @param {FileSystemEntry} entry @param {File[]} out @returns {Promise<void>} */
async function walkEntry(entry, out, depth = 0) {
  if (!entry || depth > 8 || out.length >= maxFiles) return;
  if (entry.isFile && 'file' in entry && typeof entry.file === 'function') {
    try {
      const file = await readEntryFile(/** @type {FileSystemFileEntry} */ (entry));
      if (file) out.push(file);
    } catch {}
    return;
  }
  if (!entry.isDirectory || depth === 8) return;
  const reader = /** @type {FileSystemDirectoryEntry} */ (entry).createReader();
  for (;;) {
    let batch;
    try {
      batch = await readBatch(reader);
    } catch {
      break;
    }
    if (!batch.length) break;
    for (const child of batch) await walkEntry(child, out, depth + 1);
    if (out.length >= maxFiles) break;
  }
}

/** @param {DataTransfer|null} dataTransfer */
export async function collectDroppedFiles(dataTransfer) {
  // Capture both APIs during drop. After the first await the drag store can be empty.
  const roots = Array.from(dataTransfer?.items ?? [])
    .filter(item => item.kind === 'file')
    .map(item => item.webkitGetAsEntry?.() ?? item.getAsFile?.());
  if (!roots.some(Boolean))
    return { files: Array.from(dataTransfer?.files ?? []).slice(0, maxFiles), folder: null };
  /** @type {File[]} */
  const files = [];
  let folder = null;
  for (const root of roots) {
    if (files.length >= maxFiles) break;
    if (!root) continue;
    if ('isDirectory' in root) {
      if (root.isDirectory && !folder) folder = root.name;
      await walkEntry(root, files);
    } else files.push(root);
  }
  return { files, folder };
}

/** @param {Iterable<File>} files */
export function folderNameOf(files) {
  for (const file of files ?? []) {
    const relative = String(file?.webkitRelativePath ?? '');
    if (relative.includes('/')) return relative.split('/')[0];
  }
  return null;
}
