import { STORAGE_KEYS } from '@/constants/storage-keys'
import { ERROR_CODES } from '@/constants/error-codes'
import { createSeedDatabase } from '@/repositories/mock/seed'
import type { MockDatabase } from '@/repositories/mock/types'
import { BusinessError } from '@/utils/business-error'
import type { UserProfile } from '@/types/user'
import { readStorage, writeStorage } from '@/utils/storage'

let owner: UserProfile | null = null

export function setCollectionOwner(profile: UserProfile | null): void {
  if (owner?.id !== profile?.id) memoryDb = null
  owner = profile
}

function databaseKey(): string {
  // Preserve the old shared database without attributing it to a particular login.
  return owner ? STORAGE_KEYS.MOCK_DATABASE + ':' + owner.id : STORAGE_KEYS.MOCK_DATABASE
}

const MOCK_DB_VERSION = 2
let memoryDb: MockDatabase | null = null

function cloneDb(db: MockDatabase): MockDatabase {
  return JSON.parse(JSON.stringify(db)) as MockDatabase
}

function loadOrCreateDatabase(): MockDatabase {
  const stored = readStorage<MockDatabase>(databaseKey())
  if (stored && stored.version === MOCK_DB_VERSION && stored.user && stored.species.length > 0) {
    return owner ? { ...stored, user: owner } : stored
  }
  const seeded = createSeedDatabase()
  if (owner) {
    seeded.user = owner
    seeded.instances = []
    seeded.captures = []
    seeded.discoveries = []
  }
  writeStorage(databaseKey(), seeded)
  return seeded
}

export async function initMockDatabase(): Promise<void> {
  if (!memoryDb) {
    memoryDb = loadOrCreateDatabase()
  }
}

export function getMockDb(): MockDatabase {
  if (!memoryDb) {
    memoryDb = loadOrCreateDatabase()
  }
  if (!memoryDb) {
    throw new BusinessError(ERROR_CODES.MOCK_NOT_INITIALIZED, '本地数据尚未初始化')
  }
  return memoryDb
}

export function mutateMockDb(mutator: (db: MockDatabase) => void): MockDatabase {
  const db = cloneDb(getMockDb())
  mutator(db)
  writeStorage(databaseKey(), db)
  memoryDb = db
  return db
}
