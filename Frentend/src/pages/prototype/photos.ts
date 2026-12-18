// Keep image bytes outside the small synchronous journal record.
// #ifdef H5
async function imageStore<T>(operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('flora-p1-images', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('images')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('images', 'readwrite')
      tx.onabort = () => reject(tx.error)
      const request = operation(tx.objectStore('images'))
      tx.oncomplete = () => resolve(request.result)
      db.close()
    }
  })
}
// #endif

export async function retainPhoto(path: string): Promise<string> {
  // #ifdef H5
  const response = await fetch(path)
  if (!response.ok) throw new Error('照片读取失败')
  const blob = await response.blob()
  const key = crypto.getRandomValues(new Uint32Array(4)).join('-')
  await imageStore(store => store.add(blob, key))
  return key
  // #endif
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => {
    uni.saveFile({ tempFilePath: path, success: res => resolve(res.savedFilePath), fail: reject })
  })
  // #endif
}

export async function displayPhoto(key: string): Promise<string> {
  // #ifdef H5
  const blob = await imageStore<Blob>(store => store.get(key))
  return URL.createObjectURL(blob)
  // #endif
  // #ifdef MP-WEIXIN
  return key
  // #endif
}

export function releasePreview(path: string) {
  // #ifdef H5
  if (path.startsWith('blob:')) URL.revokeObjectURL(path)
  // #endif
}
