import { Bytes, doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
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

export async function fetchGlobalModelMeta(): Promise<GlobalCloudModelMeta | null> {
  const path = `${GLOBAL_ASSET_COLLECTION}/${GLOBAL_ASSET_DOC}`;
  try {
    const snap = await getDoc(doc(db, GLOBAL_ASSET_COLLECTION, GLOBAL_ASSET_DOC));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<GlobalCloudModelMeta>;
    if (!data.version || data.version < 1) return null;
    if (data.sourceType === 'file' && (!data.totalChunks || data.totalChunks < 1)) return null;
    return data as GlobalCloudModelMeta;
  } catch (err) {
    // Allow graceful offline fallback on read if user is offline; log structured info
    console.warn('Global cloud GLB check skipped:', err);
    void path;
    return null;
  }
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

export async function syncGlobalModelFromCloud(): Promise<GlobalCloudModelMeta | null> {
  if (inFlightSyncPromise) return inFlightSyncPromise;
  inFlightSyncPromise = (async () => {
    const meta = await fetchGlobalModelMeta();
    if (!meta) return null;

    const localRecord = await getPersistedGLB(GLOBAL_GLB_KEY);
    const alreadyLoaded = Boolean(getCustomGLBCharacter(GLOBAL_GLB_KEY));
    if (localRecord?.cloudVersion === meta.version) {
      if (alreadyLoaded) return meta;
      if (localRecord.sourceType === 'file' && localRecord.buffer) {
        await importGLBCharacterBuffer(GLOBAL_GLB_KEY, localRecord.buffer.slice(0), localRecord.name);
        return meta;
      }
    }

    if (meta.sourceType === 'url' && meta.url) {
      const template = await loadGLBCharacterFromUrl(GLOBAL_GLB_KEY, meta.url);
      await savePersistedGLB({
        slotKey: GLOBAL_GLB_KEY,
        name: template.name,
        sourceType: 'url',
        url: meta.url,
        cloudVersion: meta.version,
        updatedAt: Date.now(),
      });
      return meta;
    }

  if (meta.sourceType === 'file' && meta.totalChunks > 0 && meta.totalChunks <= MAX_CHUNKS) {
    const chunkParts: Uint8Array[] = new Array(meta.totalChunks);
    const batchSize = 4;

    for (let start = 0; start < meta.totalChunks; start += batchSize) {
      const end = Math.min(meta.totalChunks, start + batchSize);
      const batchPromises: Array<Promise<void>> = [];

      for (let i = start; i < end; i++) {
        batchPromises.push(
          (async () => {
            const chunkRef = doc(
              db,
              GLOBAL_ASSET_COLLECTION,
              GLOBAL_ASSET_DOC,
              'chunks',
              String(i),
            );
            const snap = await getDoc(chunkRef);
            if (!snap.exists()) {
              throw new Error(`Missing cloud GLB chunk ${i}`);
            }
            const chunkData = snap.data() as { data?: Bytes; version?: number };
            if (!chunkData.data) {
              throw new Error(`Invalid cloud GLB chunk ${i}`);
            }
            chunkParts[i] = chunkData.data.toUint8Array();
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
    return meta;
  }

  return null;
  })();

  try {
    return await inFlightSyncPromise;
  } finally {
    inFlightSyncPromise = null;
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
    const existingSnap = await getDoc(metaRef);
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
