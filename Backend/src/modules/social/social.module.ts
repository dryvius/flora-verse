import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Module,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { randomBytes } from 'node:crypto';
import type { CurrentUser as Identity } from '../../common/auth/current-user.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuthModule } from '../auth/auth.module.js';
import {
  faces,
  inactive,
  invalid,
  settings,
  sessionAction,
  status,
  type Access,
  type Contents,
} from './session.js';

const actions = [
  'accept',
  'reject',
  'remove',
  'block',
  'report',
  'mute',
  'display',
  'defense',
  'flowers',
  'marsh',
  'join',
  'decline',
  'exit',
  'fill',
  'move',
  'duel',
] as const;
class CodeDto {
  @IsString() @MaxLength(32) code!: string;
}
class ChangeDto {
  @IsString() @MaxLength(191) linkId!: string;
  @IsInt() @Min(0) revision!: number;
  @IsIn(actions) action!: (typeof actions)[number];
  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(191, { each: true })
  ids: string[] = [];
  @IsString() @MaxLength(191) sessionId = '';
  @IsString() @MaxLength(20) choice = '';
}
const pair = (a: string, b: string) => [a, b].sort().join(':');
const identity = { nickname: true, status: true } as const;

async function active(tx: Prisma.TransactionClient, id: string) {
  if (
    !(await tx.user.findFirst({
      where: { id, status: 'ACTIVE' },
      select: { id: true },
    }))
  )
    throw new ForbiddenException('账号不可用');
}

async function invitation(
  tx: Prisma.TransactionClient,
  id: string,
  code: string,
) {
  await active(tx, id);
  const invite = await tx.friendInvite.findUnique({
    where: { code },
    include: { user: { select: identity } },
  });
  if (
    !invite ||
    invite.expiresAt.getTime() <= Date.now() ||
    invite.userId === id ||
    invite.user.status !== 'ACTIVE'
  )
    throw inactive();
  const key = pair(id, invite.userId);
  const existing = await tx.friendLink.findUnique({ where: { pair: key } });
  if (
    existing &&
    !(
      existing.status === 'pending' &&
      existing.expiresAt.getTime() <= Date.now()
    )
  )
    throw inactive();
  return { invite, key, existing };
}

@ApiTags('social')
@ApiBearerAuth('access-token')
@Controller('social')
@UseGuards(JwtAuthGuard)
class SocialController {
  constructor(private readonly db: PrismaService) {}

  @Post('code')
  async issue(@CurrentUser() user: Identity) {
    await active(this.db, user.id);
    const data = {
      code: randomBytes(10).toString('hex').toUpperCase(),
      expiresAt: new Date(Date.now() + 86400000),
    };
    await this.db.friendInvite.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    return data;
  }

  @Post('preview')
  @Header('Cache-Control', 'private, no-store')
  async preview(@CurrentUser() user: Identity, @Body() body: CodeDto) {
    const { invite } = await invitation(this.db, user.id, body.code);
    return {
      name: invite.user.nickname || '探索者',
      expiresAt: invite.expiresAt,
    };
  }

  @Post('apply')
  async apply(@CurrentUser() user: Identity, @Body() body: CodeDto) {
    return this.db.$transaction(async (tx) => {
      const { invite, key, existing } = await invitation(
        tx,
        user.id,
        body.code,
      );
      const claimed = await tx.friendInvite.deleteMany({
        where: { code: body.code, expiresAt: { gt: new Date() } },
      });
      if (!claimed.count) throw inactive();
      if (existing) await tx.friendLink.delete({ where: { id: existing.id } });
      const created = await tx.friendLink.createMany({
        data: [
          {
            hostId: invite.userId,
            guestId: user.id,
            pair: key,
            status: 'pending',
            expiresAt: invite.expiresAt,
            settings: settings(),
          },
        ],
        skipDuplicates: true,
      });
      if (!created.count) throw inactive();
      return { ok: true };
    });
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@CurrentUser() user: Identity) {
    const id = user.id;
    return this.db.$transaction(async (tx) => {
      await active(tx, id);
      const code = await tx.friendInvite.findFirst({
        where: { userId: id, expiresAt: { gt: new Date() } },
        select: { code: true, expiresAt: true },
      });
      const rewards = await tx.keepsake.findMany({
        where: { userId: id },
        select: { kind: true, createdAt: true, sessionId: true },
        orderBy: { createdAt: 'desc' },
      });
      const links = await tx.friendLink.findMany({
        where: {
          OR: [{ hostId: id }, { guestId: id }],
          status: { in: ['pending', 'friends'] },
        },
        include: {
          host: { select: identity },
          guest: { select: identity },
          sessions: { orderBy: { createdAt: 'desc' } },
        },
      });
      const contacts = [];
      for (const link of links) {
        const side = link.hostId === id ? 0 : 1;
        const peer = side === 0 ? link.guest : link.host;
        if (
          peer.status !== 'ACTIVE' ||
          (link.status === 'pending' && link.expiresAt.getTime() <= Date.now())
        )
          continue;
        const access = link.settings as Access[];
        const mine = access[side],
          theirs = access[1 - side];
        const other = side === 0 ? link.guestId : link.hostId;
        const accepted = link.status === 'friends';
        const display = accepted ? await faces(tx, other, theirs.display) : [];
        const sessions = link.sessions.map((s) => {
          const data = s.payload as Contents;
          const state = status(s);
          const closed = ['expired', 'declined', 'cancelled'].includes(state);
          return {
            id: s.id,
            kind: s.kind,
            status: state,
            startedByMe: s.starter === side,
            expiresAt: s.expiresAt,
            myTurn:
              state === 'active' &&
              (s.kind === 'flowers'
                ? !data.flowers.some((f) => f.side === side)
                : (s.starter + data.steps.length) % 2 === side),
            teams: closed ? [] : data.teams,
            steps: closed ? [] : data.steps,
            flowers: closed
              ? []
              : data.flowers.map((f) => ({
                  color: f.color,
                  face: f.face,
                  mine: f.side === side,
                })),
            report: data.report ?? null,
          };
        });
        contacts.push({
          id: link.id,
          revision: link.revision,
          name: peer.nickname || '探索者',
          status: accepted ? 'friends' : side === 0 ? 'incoming' : 'outgoing',
          expiresAt: link.expiresAt,
          mine,
          display,
          canDuel: accepted && theirs.defense.length === 3,
          sessions,
        });
      }
      return { owner: id, code, rewards, contacts };
    });
  }

  @Post('change')
  async change(@CurrentUser() user: Identity, @Body() body: ChangeDto) {
    const { action, linkId, revision, ids, sessionId, choice } = body;
    const id = user.id;
    // Removing my consent does not depend on the peer's latest edits.
    const revoke =
      (action === 'display' || action === 'defense') && !ids.length;
    return this.db.$transaction(async (tx) => {
      const changed = await tx.friendLink.updateMany({
        where: {
          id: linkId,
          ...(revoke || action === 'block' ? {} : { revision }),
          OR: [{ hostId: id }, { guestId: id }],
          status: { in: ['pending', 'friends'] },
        },
        data: { revision: { increment: 1 } },
      });
      if (changed.count !== 1) throw inactive();
      const where = { id: linkId };
      const link = await tx.friendLink.findUniqueOrThrow({ where });
      const side = link.hostId === id ? 0 : 1;
      const other = side === 0 ? link.guestId : link.hostId;
      await active(tx, id);
      await active(tx, other);
      if (link.status === 'pending' && link.expiresAt.getTime() <= Date.now())
        throw inactive();
      const access = link.settings as Access[];
      if (action === 'block' || action === 'remove' || action === 'reject') {
        if (action === 'reject' && link.status !== 'pending') throw inactive();
        if (action === 'block') {
          await tx.socialSession.deleteMany({ where: { linkId } });
          await tx.friendLink.update({
            where,
            data: { status: 'blocked', settings: settings() },
          });
        } else await tx.friendLink.delete({ where });
      } else if (action === 'report') {
        await tx.socialReport.createMany({
          data: [{ reporter: id, subject: other }],
          skipDuplicates: true,
        });
      } else if (action === 'accept') {
        if (side !== 0 || link.status !== 'pending') throw inactive();
        await tx.friendLink.update({ where, data: { status: 'friends' } });
      } else {
        if (link.status !== 'friends') throw inactive();
        if (action === 'display' || action === 'defense' || action === 'mute') {
          if (action === 'mute') access[side].muted = !access[side].muted;
          else {
            if (action === 'defense' && ids.length !== 0 && ids.length !== 3)
              throw invalid();
            await faces(
              tx,
              id,
              ids,
              action === 'defense' && ids.length ? 3 : undefined,
            );
            access[side][action] = ids;
          }
          await tx.friendLink.update({ where, data: { settings: access } });
        } else
          await sessionAction(tx, link, side, action, ids, sessionId, choice);
      }
      return { ok: true };
    });
  }
}

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [SocialController],
})
export class SocialModule {}
