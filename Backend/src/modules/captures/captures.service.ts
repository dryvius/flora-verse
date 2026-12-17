import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { ManualCaptureDto } from './manual-capture.dto.js';

@Injectable()
export class CapturesService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, input: ManualCaptureDto) {
    const { speciesId, sourceAssetId, idempotencyKey } = input;
    return this.prisma.$transaction(async (tx) => {
      // Serialize confirmations per account, including two distinct first-discovery requests.
      const users = await tx.$queryRaw<
        Array<{ status: string }>
      >`SELECT status FROM users WHERE id = ${userId} FOR UPDATE`;
      if (users[0]?.status !== 'ACTIVE')
        throw new ForbiddenException('账号不可用');

      const existing = await tx.plantCapture.findUnique({
        where: { userId_idempotencyKey: { userId, idempotencyKey } },
        include: { instance: true },
      });
      if (
        existing &&
        (existing.sourceAssetId !== sourceAssetId ||
          existing.speciesId !== speciesId)
      ) {
        throw new ConflictException('该请求编号已用于其他收录');
      }
      const species = await tx.plantSpecies.findUnique({
        where: { id: speciesId },
        include: { genus: { include: { family: true } } },
      });
      if (
        !species ||
        (!existing &&
          [
            species.status,
            species.genus.status,
            species.genus.family.status,
          ].some((status) => status !== 'ACTIVE'))
      ) {
        throw new NotFoundException('物种不可用');
      }
      if (!existing) {
        const asset = await tx.asset.findFirst({
          where: {
            id: sourceAssetId,
            ownerUserId: userId,
            kind: 'CAPTURE_SOURCE',
          },
          select: { id: true },
        });
        if (!asset) throw new NotFoundException('收录照片不可用');
      }
      const first = await tx.plantCapture.findFirst({
        where: { userId, speciesId },
        orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
        select: { id: true, capturedAt: true },
      });
      const capturedAt = new Date(
        Math.max(Date.now(), (first?.capturedAt.getTime() ?? 0) + 1),
      );
      const row =
        existing ??
        (await tx.plantCapture.create({
          data: {
            userId,
            speciesId,
            sourceAssetId,
            idempotencyKey,
            capturedAt,
            instance: {
              create: {
                ownerUserId: userId,
                speciesId,
                coverAssetId: sourceAssetId,
                capturedAt,
              },
            },
          },
          include: { instance: true },
        }));
      if (!row.instance) throw new ConflictException('收录档案不完整');
      const isFirstDiscovery = !first || first.id === row.id;
      return {
        isFirstDiscovery,
        species: {
          id: species.id,
          chineseName: species.chineseName,
          scientificName: species.scientificName,
          family: species.genus.family.chineseName,
          genus: species.genus.chineseName,
        },
        instance: {
          id: row.instance.id,
          capturedAt: row.capturedAt,
          coverImageKey: sourceAssetId,
        },
        capture: {
          id: row.id,
          userId,
          speciesId,
          recognitionTaskId: null,
          instanceId: row.instance.id,
          imageKey: sourceAssetId,
          capturedAt: row.capturedAt,
          discoveryType: isFirstDiscovery ? 'first' : 'repeat',
          confirmationType: 'manual_search',
          locationMode: 'none',
          locationData: null,
          idempotencyKey,
          createdAt: row.createdAt,
        },
      };
    });
  }
}
