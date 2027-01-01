export interface CachedVoiceRecord {
  sig: string;
  audioBase64: string;
  audioMimeType: string;
  audioDurationSec: number;
  savedAt: number;
}

const DB_NAME = 'kathputli_voice_cache_v1';
const STORE_NAME = 'voices';

function openVoiceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'sig' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedVoiceAudio(
  sig: string,
): Promise<Omit<CachedVoiceRecord, 'sig' | 'savedAt'> | null> {
  const db = await openVoiceDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(sig);
      req.onsuccess = () => {
        const val = req.result as CachedVoiceRecord | undefined;
        if (val?.audioBase64) {
          resolve({
            audioBase64: val.audioBase64,
            audioMimeType: val.audioMimeType || 'audio/wav',
            audioDurationSec: val.audioDurationSec || 5,
          });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedVoiceAudio(
  sig: string,
  entry: { audioBase64: string; audioMimeType: string; audioDurationSec: number },
): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const rec: CachedVoiceRecord = {
        sig,
        audioBase64: entry.audioBase64,
        audioMimeType: entry.audioMimeType || 'audio/wav',
        audioDurationSec: entry.audioDurationSec,
        savedAt: Date.now(),
      };
      store.put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
