export interface StoragePersistenceStatus {
  supported: boolean;
  persisted: boolean;
}

/**
 * Meminta penyimpanan persisten ke browser agar data IndexedDB tidak mudah dibersihkan otomatis.
 */
export async function requestPersistentStorage(): Promise<StoragePersistenceStatus> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return { supported: false, persisted: false };
  }

  try {
    if (typeof navigator.storage.persisted === 'function') {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) {
        return { supported: true, persisted: true };
      }
    }
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}
