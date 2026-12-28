function readEntryFile(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

function readBatch(reader) {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

async function walkEntry(entry, out, depth = 0) {
  if (!entry || depth > 8 || out.length >= 400) return;
  if (entry.isFile) {
    try {
      const file = await readEntryFile(entry);
      if (file) out.push(file);
    } catch {}
    return;
  }
  if (!entry.isDirectory) return;
  const reader = entry.createReader();
  for (;;) {
    let batch;
    try {
      batch = await readBatch(reader);
    } catch {
      break;
    }
    if (!batch.length) break;
    for (const child of batch) await walkEntry(child, out, depth + 1);
    if (out.length >= 400) break;
  }
}

export async function collectDroppedFiles(dataTransfer) {
  const items = dataTransfer?.items ? Array.from(dataTransfer.items) : [];
  const roots = items
    .filter((item) => item.kind === 'file')
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (!roots.length) return { files: Array.from(dataTransfer?.files ?? []), folder: null };
  const files = [];
  let folder = null;
  for (const root of roots) {
    if (root.isDirectory && !folder) folder = root.name;
    await walkEntry(root, files);
  }
  return { files, folder };
}

export function folderNameOf(files) {
  for (const file of files ?? []) {
    const relative = String(file?.webkitRelativePath ?? '');
    if (relative.includes('/')) return relative.split('/')[0];
  }
  return null;
}
