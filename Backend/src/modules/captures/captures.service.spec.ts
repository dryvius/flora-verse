import { describe, it, expect, vi } from 'vitest';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { CapturesService } from './captures.service.js';

const input = { speciesId: 's', sourceAssetId: 'a', idempotencyKey: 'test' };
const row = {
  ...input,
  id: 'c',
  capturedAt: new Date(),
  instance: { id: 'i' },
};

function setup() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ status: 'ACTIVE' }]),
    plantSpecies: {
      findUnique: vi.fn().mockResolvedValue({
        id: 's',
        status: 'ACTIVE',
        genus: { status: 'ACTIVE', family: { status: 'ACTIVE' } },
      }),
    },
    asset: {
      findFirst: vi.fn().mockResolvedValue({ id: 'a' }),
      update: vi.fn(),
    },
    plantInstance: {
      findFirst: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn(),
    },
    plantCapture: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(row),
    },
  };
  const service = new CapturesService({
    $transaction: (fn: (connection: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  return { service, tx };
}

describe('manual capture', () => {
  it('creates both records for the authenticated owner', async () => {
    const { service, tx } = setup();
    expect((await service.create('u', input)).isFirstDiscovery).toBe(true);
    expect(tx.plantCapture.create.mock.calls[0]?.[0]).toMatchObject({
      data: {
        userId: 'u',
        instance: { create: { ownerUserId: 'u', coverAssetId: 'a' } },
      },
    });
    tx.plantCapture.findFirst.mockResolvedValue(row);
    tx.plantCapture.create.mockResolvedValue({ ...row, id: 'next' });
    expect(
      (await service.create('u', { ...input, idempotencyKey: 'next' }))
        .isFirstDiscovery,
    ).toBe(false);
  });
  it('replays the original result and rejects conflicting input', async () => {
    const { service, tx } = setup();
    tx.plantCapture.findUnique.mockResolvedValue(row);
    tx.plantCapture.findFirst.mockResolvedValue(row);
    expect((await service.create('u', input)).instance.id).toBe('i');
    await expect(
      service.create('u', { ...input, speciesId: 'other' }),
    ).rejects.toThrow('请求编号');
    expect(tx.plantCapture.create).not.toHaveBeenCalled();
  });
  it('only accepts registered capture sources belonging to the caller', async () => {
    const { service, tx } = setup();
    tx.asset.findFirst.mockResolvedValue(null);
    await expect(service.create('u', input)).rejects.toThrow('照片不可用');
    expect(tx.asset.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'a', ownerUserId: 'u', kind: 'CAPTURE_SOURCE' },
      }),
    );
    expect(tx.plantCapture.create).not.toHaveBeenCalled();
  });
});
