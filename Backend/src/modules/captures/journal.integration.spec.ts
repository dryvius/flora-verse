import type { Server } from 'node:http';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { expect, it } from 'vitest';
import { AppModule } from '../../app.module.js';
import { configureHttpApp } from '../../configure-app.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

it('keeps private drafts, originals, retries and team changes scoped to their owner', async () => {
  const mod = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = mod.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  configureHttpApp(app);
  await app.init();
  const db = app.get(PrismaService);
  const server: Server = app.getHttpServer();
  const users: string[] = [];
  const token = (sub: string) => 'Bearer ' + app.get(JwtService).sign({ sub });
  const url = '/api/v1/journal';
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  try {
    const a = await db.user.create({ data: {} });
    users.push(a.id);
    const b = await db.user.create({ data: {} });
    users.push(b.id);
    const auth = token(a.id);
    const other = token(b.id);
    const read = () =>
      request(server).get(url).set('Authorization', auth).expect(200);
    await request(server).get(url).expect(401);
    await request(server)
      .post(url + '/photos')
      .set('Authorization', auth)
      .attach('file', Buffer.from('text'), 'bad.jpg')
      .expect(400);
    const upload = await request(server)
      .post(url + '/photos?draft=1')
      .set('Authorization', auth)
      .attach('file', png, 'flower.png')
      .expect(201);
    const { id } = (upload.body as { data: { id: string } }).data;
    expect((await read()).body).toMatchObject({
      data: { drafts: [{ id }], instances: [] },
    });
    await request(server)
      .get(url + '/photos/' + id)
      .set('Authorization', other)
      .expect(404);
    const photo = await request(server)
      .get(url + '/photos/' + id)
      .set('Authorization', auth)
      .expect(200);
    expect(photo.body).toMatchObject({
      data: { src: 'data:image/png;base64,' + png.toString('base64') },
    });
    const confirm = (
      who: string,
      key: string,
      speciesId = 'spc_helianthus_annuus',
    ) =>
      request(server)
        .post('/api/v1/captures')
        .set('Authorization', who)
        .send({ sourceAssetId: id, idempotencyKey: key, speciesId });
    await confirm(other, 'foreign').expect(404);
    const result = await confirm(auth, 'one').expect(201);
    const instance = (result.body as { data: { instance: { id: string } } })
      .data.instance.id;
    await confirm(auth, 'one', 'spc_rosa_rugosa').expect(409);
    await Promise.all([
      confirm(auth, 'two').expect(201),
      confirm(auth, 'two').expect(201),
    ]);
    const team = (ids: string[]) =>
      request(server)
        .put(url + '/team')
        .set('Authorization', auth)
        .send({ ids });
    await team([instance, instance]).expect(400);
    await team(['missing']).expect(404);
    await request(server)
      .put(url + '/instances/' + instance)
      .set('Authorization', other)
      .send({ nickname: 'other' })
      .expect(404);
    await request(server)
      .put(url + '/instances/' + instance)
      .set('Authorization', auth)
      .send({ nickname: '小满' })
      .expect(200);
    const partial = (await read()).body as {
      data: { earnedCatalogVersions: number[] };
    };
    expect(partial.data.earnedCatalogVersions).toEqual([]);
    expect(partial).toMatchObject({
      data: {
        owner: a.id,
        drafts: [],
        instances: [
          {
            id: instance,
            nickname: '小满',
            campSlot: 0,
            capture: { sourceAssetId: id },
          },
          { campSlot: null },
        ],
      },
    });
    expect(
      (await db.plantInstance.findUniqueOrThrow({ where: { id: instance } }))
        .growthBonusSeconds,
    ).toBe(30);
    await team([]).expect(200);
    const otherBefore = (
      await request(server).get(url).set('Authorization', other)
    ).body as { data: { earnedCatalogVersions: number[] } };
    expect(otherBefore.data.earnedCatalogVersions).toEqual([]);
    expect(otherBefore).toMatchObject({
      data: { instances: [], drafts: [] },
    });
    for (const [index, speciesId] of [
      'spc_opuntia_dillenii',
      'spc_taraxacum_mongolicum',
      'spc_rosa_rugosa',
    ].entries()) {
      await confirm(auth, 'catalog-' + index, speciesId).expect(201);
    }
    const completed = (await read()).body as {
      data: {
        earnedCatalogVersions: number[];
        instances: Array<{
          id: string;
          nickname: string | null;
          capture: { sourceAssetId: string | null };
        }>;
      };
    };
    expect(completed.data.earnedCatalogVersions).toEqual([1]);
    expect(completed.data.instances[0]).toMatchObject({
      id: instance,
      nickname: '小满',
      capture: { sourceAssetId: id },
    });
    const photoAgain = await request(server)
      .get(url + '/photos/' + id)
      .set('Authorization', auth)
      .expect(200);
    expect(photoAgain.body).toMatchObject({
      data: { src: 'data:image/png;base64,' + png.toString('base64') },
    });
    const otherAfter = (
      await request(server).get(url).set('Authorization', other)
    ).body as { data: { earnedCatalogVersions: number[] } };
    expect(otherAfter.data.earnedCatalogVersions).toEqual([]);
    expect(otherAfter).toMatchObject({
      data: { instances: [], drafts: [] },
    });
  } finally {
    for (const userId of users) {
      const photos = await db.asset.findMany({
        where: { ownerUserId: userId },
      });
      await db.plantInstance.deleteMany({ where: { ownerUserId: userId } });
      await db.plantCapture.deleteMany({ where: { userId } });
      await db.asset.deleteMany({ where: { ownerUserId: userId } });
      await db.user.delete({ where: { id: userId } });
      for (const photo of photos)
        if (/^[0-9a-f-]{36}$/.test(photo.objectKey))
          await unlink(join(process.cwd(), 'private-photos', photo.objectKey));
    }
    await app.close();
  }
}, 30000);
