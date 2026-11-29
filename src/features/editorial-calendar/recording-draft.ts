type RecordingBlock = { episodeId: string; index: number; chunk: Blob };

function openDrafts() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("audia-recordings", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("blocks", { keyPath: ["episodeId", "index"] });
      store.createIndex("byEpisode", "episodeId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function draftTransaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDrafts();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("blocks", mode);
      const request = run(tx.objectStore("blocks"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Falha ao acessar a gravação local."));
    });
  } finally {
    db.close();
  }
}

export function saveRecordingBlock(block: RecordingBlock) {
  return draftTransaction("readwrite", (store) => store.add(block));
}

export async function readRecordingDraft(episodeId: string) {
  const blocks: RecordingBlock[] = await draftTransaction("readonly", (store) => store.index("byEpisode").getAll(episodeId));
  if (blocks.length === 0) return null;
  blocks.sort((a, b) => a.index - b.index);
  const type = blocks[0].chunk.type;
  const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
  return new File(blocks.map((item) => item.chunk), `gravacao-${episodeId.slice(0, 8)}.${extension}`, { type });
}

export function clearRecordingDraft(episodeId: string) {
  return draftTransaction("readwrite", (store) => store.delete(
    IDBKeyRange.bound([episodeId, 0], [episodeId, Number.MAX_SAFE_INTEGER])
  ));
}
