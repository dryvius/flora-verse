import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { expect, it } from 'vitest';
import { AppModule } from '../../app.module.js';
import { configureHttpApp } from '../../configure-app.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

it('G03/W01/W02 采光、章末与战斗在断线重试后只结算一次', async () => {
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
  const { id: userId } = await db.user.create({ data: {} });
  const token = 'Bearer ' + app.get(JwtService).sign({ sub: userId });
  const url = '/api/v1/journal';
  const act = (
    revision: number,
    action: string,
    ids: string[] = [],
    light?: number,
  ) =>
    request(server)
      .post(url + '/adventure')
      .set('Authorization', token)
      .send({ revision, action, ids, light });
  try {
    await act(0, 'observe').expect(400);
    const speciesId = 'spc_helianthus_annuus';
    const capturedAt = new Date();
    const capture = await db.plantCapture.create({
      data: { userId, speciesId, capturedAt, idempotencyKey: 'first' },
    });
    const partner = await db.plantInstance.create({
      data: {
        ownerUserId: userId,
        speciesId,
        capturedAt,
        captureId: capture.id,
      },
    });
    const ids = [partner.id];
    await act(0, 'observe').expect(201);
    await act(1, 'turn').expect(201);
    await act(2, 'turn').expect(201);
    await act(3, 'start', ids).expect(400);
    await act(3, 'collect', [], 45).expect(400);
    await Promise.all([
      act(3, 'collect', [], 150).expect(201),
      act(3, 'collect', [], 150).expect(201),
    ]);
    await act(3, 'collect', [], 155).expect(409);
    await act(4, 'nourish', ['other']).expect(400);
    await act(4, 'nourish', ids).expect(201);
    await act(4, 'nourish', ids).expect(201);
    expect(
      (await db.plantInstance.findUniqueOrThrow({ where: { id: partner.id } }))
        .growthBonusSeconds,
    ).toBe(60);
    await act(5, 'collect', [], 160).expect(201);
    await db.plantInstance.update({
      where: { id: partner.id },
      data: { capturedAt: new Date(Date.now() - 360000) },
    });
    await act(6, 'nourish', ids).expect(400);
    await act(6, 'collect', [], 200).expect(201);
    await act(7, 'collect', [], 200).expect(400);
    await act(7, 'start', ids).expect(201);
    await act(8, 'skill').expect(201);
    await act(9, 'auto').expect(201);
    await act(9, 'auto').expect(201);
    const read = () =>
      request(server).get(url).set('Authorization', token).expect(200);
    expect((await read()).body).toMatchObject({
      data: {
        world: {
          sunlight: 2,
          sunlightTotal: 3,
          dawnUnlocked: true,
          stamp: true,
          cardBack: true,
          revision: 10,
          battle: { result: 'won' },
        },
      },
    });
    await act(10, 'start', ids).expect(201);
    for (let i = 11; i < 23; i++) await act(i, 'guard').expect(201);
    expect((await read()).body).toMatchObject({
      data: {
        world: {
          stamp: true,
          cardBack: true,
          sunlightTotal: 3,
          dawnUnlocked: true,
          battle: { result: 'lost' },
        },
      },
    });
    expect(await db.plantCapture.count({ where: { userId } })).toBe(1);
    expect(
      await db.plantInstance.count({
        where: { ownerUserId: userId, status: 'ACTIVE', campSlot: null },
      }),
    ).toBe(1);
  } finally {
    await db.plantInstance.deleteMany({ where: { ownerUserId: userId } });
    await db.plantCapture.deleteMany({ where: { userId } });
    await db.user.delete({ where: { id: userId } });
    await app.close();
  }
}, 30000);

it('P5.3 重复采光不叠加，消耗不减累计，晨曦可走邮戳或满三次后穿脱', async () => {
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
  const sunflower = 'spc_helianthus_annuus';
  const matureAt = new Date(Date.now() - 360000);
  const youngAt = new Date();
  const plant = async (
    ownerUserId: string,
    speciesId: string,
    key: string,
    capturedAt: Date,
  ) => {
    const capture = await db.plantCapture.create({
      data: { userId: ownerUserId, speciesId, capturedAt, idempotencyKey: key },
    });
    return db.plantInstance.create({
      data: { ownerUserId, speciesId, capturedAt, captureId: capture.id },
    });
  };
  const act = (
    authorization: string,
    revision: number,
    action: string,
    ids: string[] = [],
    light?: number,
  ) =>
    request(server)
      .post(url + '/adventure')
      .set('Authorization', authorization)
      .send({ revision, action, ids, light });
  const read = (authorization: string) =>
    request(server).get(url).set('Authorization', authorization).expect(200);
  try {
    const a = await db.user.create({ data: {} });
    users.push(a.id);
    const b = await db.user.create({ data: {} });
    users.push(b.id);
    const tokenA = token(a.id);
    const tokenB = token(b.id);
    const sun = await plant(a.id, sunflower, 'sun', matureAt);
    const sprout = await plant(a.id, sunflower, 'sprout', youngAt);
    const rose = await plant(a.id, 'spc_rosa_rugosa', 'rose', matureAt);
    const foreign = await plant(b.id, sunflower, 'foreign', matureAt);
    await Promise.all([
      act(tokenA, 0, 'collect', [], 150).expect(201),
      act(tokenA, 0, 'collect', [], 150).expect(201),
    ]);
    await act(tokenA, 0, 'collect', [], 151).expect(409);
    await act(tokenA, 1, 'collect', [], 40).expect(400);
    expect((await read(tokenA)).body).toMatchObject({
      data: {
        world: {
          sunlight: 1,
          sunlightTotal: 1,
          dawnUnlocked: false,
          stamp: false,
        },
      },
    });
    await act(tokenA, 1, 'equipDawn', [sun.id]).expect(400);
    await act(tokenA, 1, 'equipDawn', [sprout.id]).expect(400);
    await act(tokenA, 1, 'equipDawn', [foreign.id]).expect(400);
    await act(tokenA, 1, 'equipDawn', [rose.id]).expect(400);
    await act(tokenA, 1, 'equipDawn', []).expect(400);
    await act(tokenA, 1, 'equipDawn', [sun.id, sprout.id]).expect(400);
    await Promise.all([
      act(tokenA, 1, 'equipBase', [sun.id]).expect(201),
      act(tokenA, 1, 'equipBase', [sun.id]).expect(201),
    ]);
    expect(
      await db.plantInstance.findUniqueOrThrow({ where: { id: sun.id } }),
    ).toMatchObject({ dawnEquipped: false, growthBonusSeconds: 0 });
    await Promise.all([
      act(tokenA, 2, 'nourish', [sprout.id]).expect(201),
      act(tokenA, 2, 'nourish', [sprout.id]).expect(201),
    ]);
    expect(
      await db.plantInstance.findUniqueOrThrow({ where: { id: sprout.id } }),
    ).toMatchObject({ growthBonusSeconds: 60, dawnEquipped: false });
    expect((await read(tokenA)).body).toMatchObject({
      data: {
        world: {
          sunlight: 0,
          sunlightTotal: 1,
          dawnUnlocked: false,
          stamp: false,
        },
      },
    });
    await act(tokenA, 3, 'collect', [], 160).expect(201);
    await act(tokenA, 4, 'collect', [], 170).expect(201);
    expect((await read(tokenA)).body).toMatchObject({
      data: {
        world: {
          sunlight: 2,
          sunlightTotal: 3,
          dawnUnlocked: true,
          stamp: false,
        },
      },
    });
    await act(tokenA, 5, 'equipDawn', [sprout.id]).expect(400);
    await act(tokenA, 5, 'equipDawn', [foreign.id]).expect(400);
    await act(tokenA, 5, 'equipDawn', [rose.id]).expect(400);
    await act(tokenA, 5, 'equipBase', [sprout.id]).expect(400);
    await Promise.all([
      act(tokenA, 5, 'equipDawn', [sun.id]).expect(201),
      act(tokenA, 5, 'equipDawn', [sun.id]).expect(201),
    ]);
    expect(
      await db.plantInstance.findUniqueOrThrow({ where: { id: sun.id } }),
    ).toMatchObject({ dawnEquipped: true, growthBonusSeconds: 0 });
    expect(
      (await db.plantInstance.findUniqueOrThrow({ where: { id: sprout.id } }))
        .growthBonusSeconds,
    ).toBe(60);
    const equipped = (await read(tokenA)).body as {
      data: { instances: Array<{ id: string; dawnEquipped: boolean }> };
    };
    expect(equipped.data.instances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: sun.id, dawnEquipped: true }),
        expect.objectContaining({ id: sprout.id, dawnEquipped: false }),
        expect.objectContaining({ id: rose.id, dawnEquipped: false }),
      ]),
    );
    await Promise.all([
      act(tokenA, 6, 'equipBase', [sun.id]).expect(201),
      act(tokenA, 6, 'equipBase', [sun.id]).expect(201),
    ]);
    expect(
      await db.plantInstance.findUniqueOrThrow({ where: { id: sun.id } }),
    ).toMatchObject({ dawnEquipped: false, growthBonusSeconds: 0 });
    const removed = (await read(tokenA)).body as {
      data: {
        world: { sunlightTotal: number };
        instances: Array<{ id: string; dawnEquipped: boolean }>;
      };
    };
    expect(removed.data.world.sunlightTotal).toBe(3);
    expect(
      removed.data.instances.find((item) => item.id === sun.id)?.dawnEquipped,
    ).toBe(false);
    await act(tokenB, 0, 'observe').expect(201);
    await act(tokenB, 1, 'turn').expect(201);
    await act(tokenB, 2, 'turn').expect(201);
    expect((await read(tokenB)).body).toMatchObject({
      data: {
        world: {
          sunlight: 0,
          sunlightTotal: 0,
          stamp: true,
          dawnUnlocked: true,
        },
      },
    });
    await act(tokenB, 3, 'equipDawn', [sun.id]).expect(400);
    await act(tokenB, 3, 'equipDawn', [foreign.id]).expect(201);
    expect(
      await db.plantInstance.findUniqueOrThrow({ where: { id: foreign.id } }),
    ).toMatchObject({ dawnEquipped: true, growthBonusSeconds: 0 });
    await act(tokenB, 4, 'equipBase', [foreign.id]).expect(201);
    expect(
      (await db.plantInstance.findUniqueOrThrow({ where: { id: foreign.id } }))
        .dawnEquipped,
    ).toBe(false);
    expect(
      (await db.plantInstance.findUniqueOrThrow({ where: { id: sun.id } }))
        .dawnEquipped,
    ).toBe(false);
  } finally {
    for (const userId of users) {
      await db.plantInstance.deleteMany({ where: { ownerUserId: userId } });
      await db.plantCapture.deleteMany({ where: { userId } });
      await db.user.delete({ where: { id: userId } });
    }
    await app.close();
  }
}, 30000);

it('P5.4 翡翠森林按阔叶针叶裂叶首通，拒绝未解锁、错序、旧版本并按账号隔离', async () => {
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
  const sunflower = 'spc_helianthus_annuus';
  const plant = async (ownerUserId: string, key: string) => {
    const capturedAt = new Date(Date.now() - 360000);
    const capture = await db.plantCapture.create({
      data: {
        userId: ownerUserId,
        speciesId: sunflower,
        capturedAt,
        idempotencyKey: key,
      },
    });
    return db.plantInstance.create({
      data: {
        ownerUserId,
        speciesId: sunflower,
        capturedAt,
        captureId: capture.id,
      },
    });
  };
  const act = (
    authorization: string,
    revision: number,
    action: string,
    ids: string[] = [],
    light?: number,
  ) =>
    request(server)
      .post(url + '/adventure')
      .set('Authorization', authorization)
      .send({ revision, action, ids, light });
  const read = (authorization: string) =>
    request(server).get(url).set('Authorization', authorization).expect(200);
  const worldOf = async (authorization: string) =>
    (
      (await read(authorization)).body as {
        data: { world: Record<string, unknown> };
      }
    ).data.world;
  const stampChapter = async (authorization: string) => {
    await act(authorization, 0, 'observe').expect(201);
    await act(authorization, 1, 'turn').expect(201);
    await act(authorization, 2, 'turn').expect(201);
  };
  try {
    const a = await db.user.create({ data: {} });
    users.push(a.id);
    const b = await db.user.create({ data: {} });
    users.push(b.id);
    const tokenA = token(a.id);
    const tokenB = token(b.id);
    const partnerA = await plant(a.id, 'forest-a');
    const partnerB = await plant(b.id, 'forest-b');
    await act(tokenA, 0, 'forestBroad').expect(400);
    await act(tokenA, 0, 'forestNeedle').expect(400);
    await act(tokenA, 0, 'forestSplit').expect(400);
    expect(await worldOf(tokenA)).toMatchObject({
      revision: 0,
      stamp: false,
      forestStep: 0,
      forestStamp: false,
      sunlight: 0,
      cardBack: false,
      battle: null,
    });
    await stampChapter(tokenA);
    await act(tokenA, 3, 'forestNeedle').expect(400);
    await act(tokenA, 3, 'forestSplit').expect(400);
    await act(tokenA, 3, 'forestBroad', [partnerA.id]).expect(400);
    await act(tokenA, 3, 'forestBroad', [partnerB.id]).expect(400);
    await act(tokenA, 3, 'forestBroad', [], 150).expect(400);
    expect(await worldOf(tokenA)).toMatchObject({
      revision: 3,
      angle: 2,
      stamp: true,
      forestStep: 0,
      forestStamp: false,
      sunlight: 0,
      sunlightTotal: 0,
      cardBack: false,
      battle: null,
    });
    await Promise.all([
      act(tokenA, 3, 'forestBroad').expect(201),
      act(tokenA, 3, 'forestBroad').expect(201),
    ]);
    await act(tokenA, 3, 'forestNeedle').expect(409);
    expect((await act(tokenA, 3, 'forestBroad').expect(201)).body).toMatchObject(
      {
        data: {
          revision: 4,
          forestStep: 1,
          forestStamp: false,
          stamp: true,
          sunlight: 0,
        },
      },
    );
    expect(await worldOf(tokenA)).toMatchObject({
      revision: 4,
      forestStep: 1,
      forestStamp: false,
      angle: 2,
      stamp: true,
      cardBack: false,
      battle: null,
    });
    await act(tokenA, 4, 'forestBroad').expect(400);
    await act(tokenA, 4, 'forestSplit').expect(400);
    await act(tokenA, 4, 'forestNeedle', [partnerA.id]).expect(400);
    await act(tokenA, 4, 'forestNeedle', [], 80).expect(400);
    await act(tokenA, 4, 'forestNeedle').expect(201);
    await act(tokenA, 5, 'forestNeedle').expect(400);
    await act(tokenA, 5, 'forestBroad').expect(400);
    await Promise.all([
      act(tokenA, 5, 'forestSplit').expect(201),
      act(tokenA, 5, 'forestSplit').expect(201),
    ]);
    await act(tokenA, 6, 'forestBroad').expect(400);
    await act(tokenA, 6, 'forestNeedle').expect(400);
    await act(tokenA, 6, 'forestSplit').expect(400);
    await act(tokenA, 6, 'forestSplit', [partnerA.id], 120).expect(400);
    await act(tokenA, 5, 'forestBroad').expect(409);
    expect((await act(tokenA, 5, 'forestSplit').expect(201)).body).toMatchObject(
      {
        data: {
          revision: 6,
          forestStep: 3,
          forestStamp: true,
          stamp: true,
          sunlight: 0,
          sunlightTotal: 0,
          cardBack: false,
          battle: null,
        },
      },
    );
    expect(await worldOf(tokenA)).toMatchObject({
      revision: 6,
      angle: 2,
      stamp: true,
      forestStep: 3,
      forestStamp: true,
      sunlight: 0,
      sunlightTotal: 0,
      cardBack: false,
      battle: null,
    });
    expect(
      await db.plantInstance.findUniqueOrThrow({ where: { id: partnerA.id } }),
    ).toMatchObject({ growthBonusSeconds: 0, dawnEquipped: false });
    await act(tokenB, 0, 'forestBroad').expect(400);
    await act(tokenB, 0, 'forestNeedle').expect(400);
    await act(tokenB, 0, 'forestSplit', [partnerA.id]).expect(400);
    expect(await worldOf(tokenB)).toMatchObject({
      revision: 0,
      stamp: false,
      forestStep: 0,
      forestStamp: false,
    });
    await stampChapter(tokenB);
    expect(await worldOf(tokenB)).toMatchObject({
      revision: 3,
      stamp: true,
      forestStep: 0,
      forestStamp: false,
    });
    await act(tokenB, 3, 'forestBroad').expect(201);
    await act(tokenB, 4, 'forestNeedle').expect(201);
    await act(tokenB, 5, 'forestSplit').expect(201);
    expect(await worldOf(tokenB)).toMatchObject({
      revision: 6,
      forestStep: 3,
      forestStamp: true,
      sunlight: 0,
      cardBack: false,
    });
    expect(await worldOf(tokenA)).toMatchObject({
      revision: 6,
      forestStep: 3,
      forestStamp: true,
      angle: 2,
      sunlight: 0,
      cardBack: false,
      battle: null,
    });
    expect(await db.plantCapture.count({ where: { userId: a.id } })).toBe(1);
    expect(await db.plantCapture.count({ where: { userId: b.id } })).toBe(1);
  } finally {
    for (const userId of users) {
      await db.plantInstance.deleteMany({ where: { ownerUserId: userId } });
      await db.plantCapture.deleteMany({ where: { userId } });
      await db.user.delete({ where: { id: userId } });
    }
    await app.close();
  }
}, 30000);
