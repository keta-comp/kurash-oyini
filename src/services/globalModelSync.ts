import {
  Bytes,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, getGuestPlayerId, handleFirestoreError, OperationType } from '../firebase';
import {
  getCustomGLBCharacter,
  GLOBAL_GLB_KEY,
  importGLBCharacterBuffer,
  loadGLBCharacterFromUrl,
} from '../three/characterPipeline';
import { getPersistedGLB, savePersistedGLB } from '../utils/glbStorage';

const GLOBAL_ASSET_COLLECTION = 'site_assets';
const GLOBAL_ASSET_DOC = 'global_wrestler';
const CHUNK_BYTE_SIZE = 480_000; // Safely below Firestore 1 MiB document ceiling
const MAX_CHUNKS = 64; // ~30 MB max GLB

export interface GlobalCloudModelMeta {
  slotKey: '__global__';
  name: string;
  sourceType: 'file' | 'url';
  url: string;
  totalChunks: number;
  byteLength: number;
  version: number;
  uploaderUid: string;
  uploaderName: string;
}

function isOfflineFirestoreError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  const code = (err as { code?: string } | null)?.code ?? '';
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('unavailable')
  );
}

export async function fetchGlobalModelMeta(): Promise<GlobalCloudModelMeta | null> {
  const metaRef = doc(db, GLOBAL_ASSET_COLLECTION, GLOBAL_ASSET_DOC);
  let snap;
  try {
    snap = await getDocFromServer(metaRef);
  } catch (err) {
    if (isOfflineFirestoreError(err)) {
      snap = await getDoc(metaRef);
    } else {
      throw err;
    }
  }

  if (!snap.exists()) return null;
  const data = snap.data() as Partial<GlobalCloudModelMeta>;
  if (!data.version || data.version < 1) return null;
  if (data.sourceType === 'file' && (!data.totalChunks || data.totalChunks < 1)) return null;
  return data as GlobalCloudModelMeta;
}

export function subscribeGlobalModelMeta(
  onMeta: (meta: GlobalCloudModelMeta) => void,
): () => void {
  const metaRef = doc(db, GLOBAL_ASSET_COLLECTION, GLOBAL_ASSET_DOC);
  return onSnapshot(
    metaRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<GlobalCloudModelMeta>;
      if (!data.version || data.version < 1) return;
      if (data.sourceType === 'file' && (!data.totalChunks || data.totalChunks < 1)) return;
      onMeta(data as GlobalCloudModelMeta);
    },
    () => {
      // Ignore offline/transient snapshot errors
    },
  );
}

let inFlightSyncPromise: Promise<GlobalCloudModelMeta | null> | null = null;
const activeProgressCallbacks = new Set<(pct: number) => void>();

function notifyProgress(pct: number): void {
  activeProgressCallbacks.forEach((cb) => {
    try {
      cb(pct);
    } catch {
      // Ignore UI listener error
    }
  });
}

async function fetchChunkWithRetry(index: number, maxAttempts = 3): Promise<Uint8Array> {
  const chunkRef = doc(
    db,
    GLOBAL_ASSET_COLLECTION,
    GLOBAL_ASSET_DOC,
    'chunks',
    String(index),
  );

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const snap = attempt === 0 ? await getDoc(chunkRef) : await getDocFromServer(chunkRef);
      if (!snap.exists()) {
        throw new Error(`Missing cloud GLB chunk ${index}`);
      }
      const chunkData = snap.data() as { data?: Bytes; version?: number };
      if (!chunkData.data) {
        throw new Error(`Invalid cloud GLB chunk ${index}`);
      }
      return chunkData.data.toUint8Array();
    } catch (err) {
      lastErr = err;
      if (attempt + 1 < maxAttempts) {
        await new Promise((res) => window.setTimeout(res, 350 * (attempt + 1)));
      }
    }
  }
  throw lastErr ?? new Error(`Failed to fetch chunk ${index}`);
}

export async function syncGlobalModelFromCloud(options?: {
  onProgress?: (pct: number) => void;
}): Promise<GlobalCloudModelMeta | null> {
  if (options?.onProgress) {
    activeProgressCallbacks.add(options.onProgress);
  }

  if (inFlightSyncPromise) {
    try {
      return await inFlightSyncPromise;
    } finally {
      if (options?.onProgress) {
        activeProgressCallbacks.delete(options.onProgress);
      }
    }
  }

  inFlightSyncPromise = (async () => {
    const meta = await fetchGlobalModelMeta();
    if (!meta) return null;

    const localRecord = await getPersistedGLB(GLOBAL_GLB_KEY);
    const alreadyLoaded = Boolean(getCustomGLBCharacter(GLOBAL_GLB_KEY));
    if (localRecord?.cloudVersion === meta.version) {
      if (alreadyLoaded) {
        notifyProgress(100);
        return meta;
      }
      if (localRecord.sourceType === 'file' && localRecord.buffer) {
        try {
          notifyProgress(85);
          await importGLBCharacterBuffer(GLOBAL_GLB_KEY, localRecord.buffer.slice(0), localRecord.name);
          notifyProgress(100);
          return meta;
        } catch {
          // Corrupted local cache; re-download from Firestore
        }
      }
    }

    if (meta.sourceType === 'url' && meta.url) {
      notifyProgress(35);
      const template = await loadGLBCharacterFromUrl(GLOBAL_GLB_KEY, meta.url);
      await savePersistedGLB({
        slotKey: GLOBAL_GLB_KEY,
        name: template.name,
        sourceType: 'url',
        url: meta.url,
        cloudVersion: meta.version,
        updatedAt: Date.now(),
      });
      notifyProgress(100);
      return meta;
    }

    if (meta.sourceType === 'file' && meta.totalChunks > 0 && meta.totalChunks <= MAX_CHUNKS) {
      notifyProgress(5);
      const chunkParts: Uint8Array[] = new Array(meta.totalChunks);
      const batchSize = 6;
      let loadedChunks = 0;

      for (let start = 0; start < meta.totalChunks; start += batchSize) {
        const end = Math.min(meta.totalChunks, start + batchSize);
        const batchPromises: Array<Promise<void>> = [];

        for (let i = start; i < end; i++) {
          batchPromises.push(
            (async () => {
              chunkParts[i] = await fetchChunkWithRetry(i, 3);
              loadedChunks += 1;
              notifyProgress(5 + Math.round((loadedChunks / meta.totalChunks) * 88));
            })(),
          );
        }
        await Promise.all(batchPromises);
      }

      const totalLen = chunkParts.reduce((sum, part) => sum + part.byteLength, 0);
      const combined = new Uint8Array(totalLen);
      let offset = 0;
      for (const part of chunkParts) {
        combined.set(part, offset);
        offset += part.byteLength;
      }

      notifyProgress(95);
      const buffer = combined.buffer;
      const template = await importGLBCharacterBuffer(GLOBAL_GLB_KEY, buffer.slice(0), meta.name);
      await savePersistedGLB({
        slotKey: GLOBAL_GLB_KEY,
        name: template.name,
        sourceType: 'file',
        buffer,
        cloudVersion: meta.version,
        updatedAt: Date.now(),
      });
      notifyProgress(100);
      return meta;
    }

    return null;
  })();

  try {
    return await inFlightSyncPromise;
  } finally {
    inFlightSyncPromise = null;
    if (options?.onProgress) {
      activeProgressCallbacks.delete(options.onProgress);
    }
  }
}

export async function publishGlobalGLBToCloud(params: {
  name: string;
  sourceType: 'file' | 'url';
  buffer?: ArrayBuffer;
  url?: string;
  uploaderName?: string;
  onProgress?: (pct: number) => void;
}): Promise<GlobalCloudModelMeta> {
  const user = auth.currentUser;
  const uploaderUid = user?.uid || getGuestPlayerId();
  const cleanName = (params.name || 'Kurash_Polvon.glb').slice(0, 120);
  const uploaderName = (
    user?.displayName ||
    user?.email?.split('@')[0] ||
    params.uploaderName ||
    'Admin'
  ).slice(0, 64);

  const metaRef = doc(db, GLOBAL_ASSET_COLLECTION, GLOBAL_ASSET_DOC);
  const metaPath = `${GLOBAL_ASSET_COLLECTION}/${GLOBAL_ASSET_DOC}`;

  let currentVersion = 0;
  let docExists = false;
  try {
    const existingSnap = await getDocFromServer(metaRef).catch(() => getDoc(metaRef));
    if (existingSnap.exists()) {
      docExists = true;
      const prev = existingSnap.data() as { version?: number };
      currentVersion = typeof prev.version === 'number' ? prev.version : 0;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, metaPath);
  }

  const nextVersion = Math.max(1, currentVersion + 1);

  if (params.sourceType === 'url' && params.url) {
    params.onProgress?.(40);
    const payload = {
      slotKey: '__global__' as const,
      name: cleanName,
      sourceType: 'url' as const,
      url: params.url.slice(0, 512),
      totalChunks: 0,
      byteLength: 0,
      version: nextVersion,
      uploaderUid,
      uploaderName,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(metaRef, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, metaPath);
    }
    await savePersistedGLB({
      slotKey: GLOBAL_GLB_KEY,
      name: cleanName,
      sourceType: 'url',
      url: params.url,
      cloudVersion: nextVersion,
      updatedAt: Date.now(),
    });
    params.onProgress?.(100);
    return {
      slotKey: '__global__',
      name: cleanName,
      sourceType: 'url',
      url: params.url,
      totalChunks: 0,
      byteLength: 0,
      version: nextVersion,
      uploaderUid,
      uploaderName,
    };
  }

  if (!params.buffer) {
    throw new Error('GLB fayl topilmadi');
  }

  const bytes = new Uint8Array(params.buffer);
  const totalChunks = Math.ceil(bytes.byteLength / CHUNK_BYTE_SIZE);
  if (totalChunks < 1 || totalChunks > MAX_CHUNKS) {
    throw new Error(
      `GLB hajmi juda katta (${(bytes.byteLength / (1024 * 1024)).toFixed(1)} MB). Maksimal 30 MB ruxsat etiladi.`,
    );
  }

  // Ensure parent document exists first (required by security rules `exists(...)` check on chunk writes)
  if (!docExists) {
    try {
      await setDoc(metaRef, {
        slotKey: '__global__',
        name: cleanName,
        sourceType: 'file',
        url: '',
        totalChunks: 0,
        byteLength: 0,
        version: 0,
        uploaderUid,
        uploaderName,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, metaPath);
    }
  }

  // Upload chunks in parallel batches of 3 for fast mobile uploads
  let completed = 0;
  const batchSize = 3;
  for (let start = 0; start < totalChunks; start += batchSize) {
    const end = Math.min(totalChunks, start + batchSize);
    const batchPromises: Array<Promise<void>> = [];

    for (let idx = start; idx < end; idx++) {
      const slice = bytes.subarray(idx * CHUNK_BYTE_SIZE, (idx + 1) * CHUNK_BYTE_SIZE);
      const chunkPath = `${metaPath}/chunks/${idx}`;
      const chunkRef = doc(db, GLOBAL_ASSET_COLLECTION, GLOBAL_ASSET_DOC, 'chunks', String(idx));
      batchPromises.push(
        (async () => {
          try {
            await setDoc(chunkRef, {
              index: idx,
              version: nextVersion,
              data: Bytes.fromUint8Array(slice),
              uploaderUid,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, chunkPath);
          }
          completed += 1;
          params.onProgress?.(Math.min(92, Math.round((completed / totalChunks) * 92)));
        })(),
      );
    }
    await Promise.all(batchPromises);
  }

  // Publish final metadata doc atomically so all devices switch to nextVersion at once
  try {
    await setDoc(metaRef, {
      slotKey: '__global__',
      name: cleanName,
      sourceType: 'file',
      url: '',
      totalChunks,
      byteLength: bytes.byteLength,
      version: nextVersion,
      uploaderUid,
      uploaderName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, metaPath);
  }

  await savePersistedGLB({
    slotKey: GLOBAL_GLB_KEY,
    name: cleanName,
    sourceType: 'file',
    buffer: params.buffer,
    cloudVersion: nextVersion,
    updatedAt: Date.now(),
  });
  params.onProgress?.(100);

  return {
    slotKey: '__global__',
    name: cleanName,
    sourceType: 'file',
    url: '',
    totalChunks,
    byteLength: bytes.byteLength,
    version: nextVersion,
    uploaderUid,
    uploaderName,
  };
}
