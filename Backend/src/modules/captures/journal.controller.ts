import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsString,
  MaxLength,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CurrentUser as Identity } from '../../common/auth/current-user.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import {
  ActionDto,
  AdventureService,
  growth,
  worldView,
} from '../adventure/adventure.js';
import {
  catalogSpeciesIds,
  earnedCatalogVersions,
  resolveCatalog,
  toJournalSpecies,
  visibleCatalog,
} from './catalog.js';

const directory = join(process.cwd(), 'private-photos');

class TeamDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  ids!: string[];
}
class NameDto {
  @IsString()
  @MaxLength(12)
  nickname!: string;
}

@ApiTags('journal')
@ApiBearerAuth('access-token')
@Controller('journal')
@UseGuards(JwtAuthGuard)
export class JournalController {
  constructor(
    private readonly db: PrismaService,
    private readonly adventure: AdventureService,
  ) {}

  @Post('adventure')
  act(@CurrentUser() user: Identity, @Body() input: ActionDto) {
    return this.adventure.act(user.id, input);
  }

  private async active(id: string) {
    if (
      !(await this.db.user.findFirst({
        where: { id, status: 'ACTIVE' },
        select: { id: true },
      }))
    )
      throw new ForbiddenException('账号不可用');
  }

  @Post('photos')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(
    @CurrentUser() user: Identity,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query('draft') draft?: string,
  ) {
    await this.active(user.id);
    const data = file?.buffer;
    if (!data?.length) throw new BadRequestException('请选择照片');
    const mimeType =
      data.subarray(0, 3).toString('hex') === 'ffd8ff'
        ? 'image/jpeg'
        : data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          ? 'image/png'
          : null;
    if (!mimeType) throw new BadRequestException('仅支持 JPEG 或 PNG');
    const objectKey = randomUUID();
    await mkdir(directory, { recursive: true });
    const path = join(directory, objectKey);
    await writeFile(path, data, { flag: 'wx', mode: 0o600 });
    try {
      return await this.db.asset.create({
        data: {
          ownerUserId: user.id,
          kind: 'CAPTURE_SOURCE',
          storageProvider: 'LOCAL',
          objectKey,
          visibility: 'PRIVATE',
          sizeBytes: data.length,
          mimeType,
          draft: draft === '1',
        },
        select: { id: true },
      });
    } catch (error) {
      await unlink(path);
      throw error;
    }
  }

  @Get('photos/:id')
  @Header('Cache-Control', 'private, no-store')
  async photo(@CurrentUser() user: Identity, @Param('id') id: string) {
    await this.active(user.id);
    const asset = await this.db.asset.findFirst({
      where: {
        id,
        ownerUserId: user.id,
        kind: 'CAPTURE_SOURCE',
        storageProvider: 'LOCAL',
        visibility: 'PRIVATE',
      },
    });
    if (!asset || !/^[0-9a-f-]{36}$/.test(asset.objectKey))
      throw new NotFoundException('原照不可用');
    const bytes = await readFile(join(directory, asset.objectKey)).catch(
      () => null,
    );
    if (!bytes) throw new NotFoundException('原照不可用');
    return {
      src: 'data:' + asset.mimeType + ';base64,' + bytes.toString('base64'),
    };
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async read(@CurrentUser() user: Identity) {
    await this.active(user.id);
    const catalog = resolveCatalog();
    const [species, instances, drafts, adventure, history] =
      await this.db.$transaction([
        this.db.plantSpecies.findMany({
          where: {
            id: { in: catalogSpeciesIds(catalog.batches) },
            status: 'ACTIVE',
            genus: { status: 'ACTIVE', family: { status: 'ACTIVE' } },
          },
          select: {
            id: true,
            chineseName: true,
            scientificName: true,
            commonNames: true,
            description: true,
            characteristics: true,
          },
        }),
        this.db.plantInstance.findMany({
          where: {
            ownerUserId: user.id,
            status: 'ACTIVE',
            capture: { userId: user.id },
          },
          orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            speciesId: true,
            nickname: true,
            campSlot: true,
            growthBonusSeconds: true,
            dawnEquipped: true,
            capturedAt: true,
            species: { select: { chineseName: true } },
            capture: {
              select: { id: true, sourceAssetId: true, idempotencyKey: true },
            },
          },
        }),
        this.db.asset.findMany({
          where: {
            ownerUserId: user.id,
            kind: 'CAPTURE_SOURCE',
            draft: true,
            captureSources: { none: {} },
          },
          select: { id: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        }),
        this.db.adventure.findUnique({ where: { userId: user.id } }),
        this.db.plantCapture.findMany({
          where: { userId: user.id, instance: { ownerUserId: user.id } },
          distinct: ['speciesId'],
          select: { speciesId: true },
        }),
      ]);
    const now = Date.now();
    const published = visibleCatalog(
      species.map((item) => item.id),
      catalog.batches,
    );
    return {
      owner: user.id,
      world: worldView(adventure, now),
      species: species.map((item) => toJournalSpecies(item)),
      drafts,
      instances: instances.map(({ growthBonusSeconds, ...item }) => ({
        ...item,
        growth: growth(item.capturedAt, growthBonusSeconds, now),
      })),
      catalogPreview: catalog.catalogPreview,
      catalogVersion: published.catalogVersion,
      batches: published.batches,
      earnedCatalogVersions: earnedCatalogVersions(
        history.map((item) => item.speciesId),
        catalog.batches,
      ),
    };
  }

  @Put('team')
  async team(@CurrentUser() user: Identity, @Body() input: TeamDto) {
    return this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ status: string }>
      >`SELECT status FROM users WHERE id = ${user.id} FOR UPDATE`;
      if (rows[0]?.status !== 'ACTIVE')
        throw new ForbiddenException('账号不可用');
      const where = { ownerUserId: user.id, status: 'ACTIVE' as const };
      await tx.plantInstance.updateMany({
        where: { ...where, campSlot: { not: null } },
        data: { campSlot: null },
      });
      for (const [campSlot, id] of input.ids.entries()) {
        const result = await tx.plantInstance.updateMany({
          where: { ...where, id },
          data: { campSlot },
        });
        if (result.count !== 1) throw new NotFoundException('伙伴不可用');
      }
      return { ids: input.ids };
    });
  }

  @Put('instances/:id')
  async rename(
    @CurrentUser() user: Identity,
    @Param('id') id: string,
    @Body() input: NameDto,
  ) {
    await this.active(user.id);
    const result = await this.db.plantInstance.updateMany({
      where: { id, ownerUserId: user.id, status: 'ACTIVE' },
      data: { nickname: input.nickname.trim() },
    });
    if (!result.count) throw new NotFoundException('伙伴不可用');
    return { id };
  }
}
