import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { expect, it } from 'vitest';
import { AppModule } from '../../app.module.js';
import { configureHttpApp } from '../../configure-app.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

type Link = {
  id: string;
  revision: number;
  display: unknown[];
  canDuel: boolean;
  sessions: { id: string; status: string; report: unknown; myTurn: boolean }[];
};
it('S01–S06 isolates displays, serializes shared progress and preserves both rewards', async () => {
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
  const url = '/api/v1/social';
  const auth = (id: string) =>
    'Bearer ' + app.get(JwtService).sign({ sub: id });
  const post = (id: string, path: string, data: object = {}) =>
    request(server)
      .post(url + '/' + path)
      .set('Authorization', auth(id))
      .send(data);
  const read = async (id: string) => {
    const response = await request(server)
      .get(url)
      .set('Authorization', auth(id))
      .expect(200);
    return (response.body as { data: { contacts: Link[]; rewards: unknown[] } })
      .data;
  };
  const issue = async (id: string) =>
    ((await post(id, 'code').expect(201)).body as { data: { code: string } })
      .data.code;
  const make = async (name: string) => {
    const { id } = await db.user.create({ data: { nickname: name } });
    users.push(id);
    return id;
  };
  async function grow(userId: string) {
    const ids: string[] = [];
    const capturedAt = new Date(Date.now() - 400000);
    for (const speciesId of [
      'spc_rosa_rugosa',
      'spc_helianthus_annuus',
      'spc_opuntia_dillenii',
    ]) {
      const capture = await db.plantCapture.create({
        data: { userId, speciesId, capturedAt, idempotencyKey: speciesId },
      });
      const partner = await db.plantInstance.create({
        data: {
          ownerUserId: userId,
          speciesId,
          capturedAt,
          captureId: capture.id,
          nickname: 'PRIVATE',
        },
      });
      ids.push(partner.id);
    }
    return ids;
  }
  try {
    const a = await make('甲'),
      b = await make('乙'),
      c = await make('丙');
    const aa = await grow(a),
      bb = await grow(b);
    const expired = await issue(a);
    await db.friendInvite.update({
      where: { userId: a },
      data: { expiresAt: new Date(0) },
    });
    await post(b, 'preview', { code: expired }).expect(409);
    const code = await issue(a);
    await post(a, 'apply', { code }).expect(409);
    await post(b, 'preview', { code }).expect(201);
    expect((await read(b)).contacts).toEqual([]);
    await post(b, 'apply', { code }).expect(201);
    await post(c, 'apply', { code }).expect(409);
    const link = async (id = a) => (await read(id)).contacts[0];
    function change(
      id: string,
      l: Link,
      action: string,
      ids: string[] = [],
      choice = '',
    ) {
      return post(id, 'change', {
        action,
        linkId: l.id,
        revision: l.revision,
        ids,
        choice,
        sessionId: l.sessions[0]?.id ?? '',
      });
    }
    await change(b, await link(), 'accept').expect(409);
    await change(a, await link(), 'reject').expect(201);
    await post(b, 'apply', { code }).expect(409);
    await post(b, 'apply', { code: await issue(a) }).expect(201);
    await change(a, await link(), 'accept').expect(201);
    await change(c, await link(), 'display', aa).expect(409);
    expect((await link(b)).display).toEqual([]);
    await change(a, await link(), 'display', [bb[0]]).expect(400);
    await change(a, await link(), 'display', [aa[0]]).expect(201);
    const view = await link(b);
    expect(view.display).toEqual([
      { name: '玫瑰', speciesId: 'spc_rosa_rugosa', mature: true },
    ]);
    expect(JSON.stringify(view)).not.toContain(aa[0]);
    expect(JSON.stringify(view)).not.toContain('PRIVATE');
    const prior = await link();
    await change(b, prior, 'display', [bb[1]]).expect(201);
    await change(a, prior, 'display').expect(201);
    expect((await link(b)).display).toEqual([]);
    await change(a, await link(), 'flowers').expect(201);
    await change(b, await link(), 'join').expect(201);
    const both = await link();
    const race = await Promise.all([
      change(a, both, 'fill', [aa[0]]),
      change(b, both, 'fill', [bb[0]]),
    ]);
    expect(race.map((r) => r.status).sort()).toEqual([201, 409]);
    const first = race[0].status === 201;
    const last = await link();
    await change(first ? a : b, last, 'fill', [first ? aa[1] : bb[1]]).expect(
      400,
    );
    await change(first ? b : a, last, 'fill', [first ? bb[1] : aa[1]]).expect(
      201,
    );
    await change(first ? b : a, last, 'fill', [first ? bb[1] : aa[1]]).expect(
      409,
    );
    expect((await read(a)).rewards).toHaveLength(1);
    expect((await read(b)).rewards).toHaveLength(1);
    await change(a, await link(), 'marsh', aa.slice(0, 2)).expect(201);
    await change(b, await link(), 'join', bb.slice(0, 2)).expect(201);
    const before = await link();
    await change(b, before, 'move', [], '点亮雾灯').expect(409);
    await change(a, before, 'move', [], '点亮雾灯').expect(201);
    await change(a, before, 'move', [], '点亮雾灯').expect(409);
    expect((await link(b)).sessions[0].myTurn).toBe(true);
    await change(b, await link(), 'move', [], '石桥').expect(201);
    await change(b, await link(), 'defense', bb).expect(201);
    await change(a, await link(), 'duel', aa).expect(201);
    const result = (await link()).sessions[0].report;
    expect(result).toMatchObject({ rules: 1 });
    await change(b, await link(), 'defense').expect(201);
    await change(a, await link(), 'duel', aa).expect(400);
    expect((await link()).sessions[0].report).toEqual(result);
    expect(
      await db.plantInstance.count({
        where: { ownerUserId: a, campSlot: null, status: 'ACTIVE' },
      }),
    ).toBe(3);
    await change(a, await link(), 'flowers').expect(201);
    const old = await link();
    await db.socialSession.update({
      where: { id: old.sessions[0].id },
      data: { expiresAt: new Date(0) },
    });
    await change(b, old, 'join').expect(409);
    await change(b, old, 'block').expect(201);
    await change(a, old, 'exit').expect(409);
    await post(a, 'preview', { code: await issue(b) }).expect(409);
    for (const id of [a, b]) {
      const end = await read(id);
      expect(end.contacts).toEqual([]);
      expect(end.rewards).toHaveLength(2);
    }
  } finally {
    for (const userId of users) {
      await db.plantInstance.deleteMany({ where: { ownerUserId: userId } });
      await db.plantCapture.deleteMany({ where: { userId } });
      await db.user.delete({ where: { id: userId } });
    }
    await app.close();
  }
}, 45000);
