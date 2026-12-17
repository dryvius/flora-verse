import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { expect, it } from 'vitest';
import { AppModule } from '../../app.module.js';
import { configureHttpApp } from '../../configure-app.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

it('confirms simultaneous manual requests once per key and counts only one first discovery', async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  configureHttpApp(app);
  await app.init();
  const db = app.get(PrismaService);
  const server: Server = app.getHttpServer();
  try {
    const species = await db.plantSpecies.findFirstOrThrow({
      where: { status: 'ACTIVE' },
    });
    const { id: userId } = await db.user.create({ data: {} });
    try {
      const asset = await db.asset.create({
        data: {
          ownerUserId: userId,
          kind: 'CAPTURE_SOURCE',
          storageProvider: 'LOCAL',
          objectKey: 'test/' + userId,
        },
      });
      const token = app.get(JwtService).sign({ sub: userId });
      const confirm = (key: string) =>
        request(server)
          .post('/api/v1/captures')
          .set('Authorization', 'Bearer ' + token)
          .send({
            sourceAssetId: asset.id,
            speciesId: species.id,
            idempotencyKey: key,
          })
          .expect(201);
      const results = await Promise.all([confirm('one'), confirm('two')]);
      const first = results.filter(
        (result) =>
          (result.body as { data: { isFirstDiscovery: boolean } }).data
            .isFirstDiscovery,
      );
      expect(first).toHaveLength(1);
      const retry = await confirm('one');
      expect(retry.body).toMatchObject({
        data: (results[0].body as { data: unknown }).data,
      });
      expect(
        await db.plantInstance.count({ where: { ownerUserId: userId } }),
      ).toBe(2);
    } finally {
      await db.plantInstance.deleteMany({ where: { ownerUserId: userId } });
      await db.plantCapture.deleteMany({ where: { userId } });
      await db.asset.deleteMany({ where: { ownerUserId: userId } });
      await db.user.delete({ where: { id: userId } });
    }
  } finally {
    await app.close();
  }
}, 30000);
