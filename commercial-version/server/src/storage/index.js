import { LocalStorageAdapter } from './LocalStorageAdapter.js'

let storageInstance = null

export function getStorage() {
  if (!storageInstance) {
    storageInstance = new LocalStorageAdapter()
  }
  return storageInstance
}

export function setStorage(adapter) {
  storageInstance = adapter
}

export { StorageAdapter } from './StorageAdapter.js'
export { LocalStorageAdapter } from './LocalStorageAdapter.js'