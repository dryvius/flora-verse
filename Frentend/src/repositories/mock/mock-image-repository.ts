import { MOCK_UPLOAD_DELAY_MS } from '@/constants/app'
import { ImageVariant } from '@/enums/image-variant'
import { delay } from '@/repositories/mock/delay'
import { resolveMockImageUrl } from '@/repositories/mock/image-url'
import { getMockDb } from '@/repositories/mock/store'
import type { ImageRepository } from '@/repositories/interfaces/image-repository'
import type { ImageAsset } from '@/types/api'
import { createId } from '@/utils/id'

// Only the currently reviewed image is staged. Discarded previews never consume saved-file quota.
let staged: { owner: string; key: string; path: string; saved?: Promise<string> } | null = null

async function persistLocalFile(tempPath: string): Promise<string> {
  if (tempPath.startsWith('blob:')) {
    const blob = await (await fetch(tempPath)).blob()
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('无法读取照片，请重新选择'))
      reader.readAsDataURL(blob)
    })
  }
  return new Promise((resolve, reject) => {
    uni.saveFile({
      tempFilePath: tempPath,
      success: res => resolve(res.savedFilePath),
      fail: () => reject(new Error('照片保存失败，请检查本机空间后重试'))
    })
  })
}

export async function saveStagedImage(key: string): Promise<string> {
  const pending = staged
  if (!pending || pending.key !== key || pending.owner !== getMockDb().user.id) {
    throw new Error('照片已失效，请重新选择')
  }
  pending.saved ??= persistLocalFile(pending.path).catch(error => {
    pending.saved = undefined
    throw error
  })
  return pending.saved
}

export class MockImageRepository implements ImageRepository {
  async upload(localFilePath: string): Promise<ImageAsset> {
    const owner = getMockDb().user.id
    await delay(MOCK_UPLOAD_DELAY_MS)
    if (getMockDb().user.id !== owner) throw new Error('账号已切换，请重新拍摄')
    const imageKey = createId('img')
    staged = { owner, key: imageKey, path: localFilePath }
    return {
      imageKey,
      originalUrl: localFilePath,
      displayUrl: localFilePath,
      thumbnailUrl: localFilePath
    }
  }

  resolveUrl(imageKey: string, _variant: ImageVariant): string {
    return resolveMockImageUrl(getMockDb(), imageKey)
  }
}
