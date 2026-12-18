import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { createHash } from 'node:crypto';
import { Prisma, type Adventure } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { autoBattle, beginBattle, playTurn, type Battle } from './battle.js';

const forestOrder = ['forestBroad', 'forestNeedle', 'forestSplit'] as const;
const actions = [
  'collect',
  'nourish',
  'observe',
  'turn',
  'start',
  'cleanse',
  'guard',
  'skill',
  'auto',
  'equipDawn',
  'equipBase',
  ...forestOrder,
] as const;
const dailyLimit = 3;
const dawnThreshold = 3;
const sunflowerId = 'spc_helianthus_annuus';
const dayOf = (now: number) =>
  new Date(now + 8 * 3600000).toISOString().slice(0, 10);

export class ActionDto {
  @IsInt() @Min(0) revision!: number;
  @IsIn(actions) action!: (typeof actions)[number];
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(191, { each: true })
  ids?: string[];
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(255)
  light?: number;
}

export function growth(capturedAt: Date, bonus: number, now: number) {
  return Math.min(
    100,
    Math.max(0, Math.floor((now - capturedAt.getTime() + bonus * 1000) / 3000)),
  );
}

export function worldView(row: Adventure | null, now = Date.now()) {
  const sunlightTotal = row?.sunlightTotal ?? 0;
  const stamp = row?.angle === 2;
  const forestStep = row?.forestStep ?? 0;
  return {
    revision: row?.revision ?? 0,
    sunlight: row?.sunlight ?? 0,
    sunlightTotal,
    remaining: dailyLimit - (row?.day === dayOf(now) ? row.collected : 0),
    observed: row?.observed ?? false,
    angle: row?.angle ?? 0,
    stamp,
    dawnUnlocked: sunlightTotal >= dawnThreshold || stamp,
    cardBack: row?.cleared ?? false,
    forestStep,
    forestStamp: forestStep === 3,
    battle: (row?.battle ?? null) as Battle | null,
  };
}

@Injectable()
export class AdventureService {
  constructor(private readonly db: PrismaService) {}

  act(userId: string, input: ActionDto) {
    const { action, revision, ids = [], light } = input;
    const hash = createHash('sha256')
      .update(JSON.stringify([action, revision, ids, light]))
      .digest('hex');
    return this.db.$transaction(async (tx) => {
      const users = await tx.$queryRaw<
        Array<{ status: string }>
      >`SELECT status FROM users WHERE id = ${userId} FOR UPDATE`;
      if (users[0]?.status !== 'ACTIVE')
        throw new ForbiddenException('账号不可用');
      const row = await tx.adventure.findUnique({ where: { userId } });
      const now = Date.now();
      const state = worldView(row, now);
      if (state.revision !== revision) {
        if (row?.lastAction === hash) return state;
        throw new ConflictException('进度已更新，请同步后继续');
      }
      if (
        forestOrder.some((name) => name === action) &&
        (ids.length > 0 || light !== undefined)
      )
        throw new BadRequestException('叶影谜题不接受伙伴或光线');
      const where = { ownerUserId: userId, status: 'ACTIVE' as const };
      const members = ids.length
        ? await tx.plantInstance.findMany({
            where: { ...where, id: { in: ids } },
            select: {
              id: true,
              nickname: true,
              speciesId: true,
              species: { select: { chineseName: true } },
              capturedAt: true,
              growthBonusSeconds: true,
            },
          })
        : [];
      if (
        members.length !== ids.length ||
        ids.some((id) => !members.some((m) => m.id === id))
      )
        throw new BadRequestException('伙伴不可用');
      const mature = (m: (typeof members)[number]) =>
        growth(m.capturedAt, m.growthBonusSeconds, now) === 100;
      switch (action) {
        case 'collect':
          if (!state.remaining)
            throw new BadRequestException('今天的日光已收集完');
          if (light === undefined || light < 110)
            throw new BadRequestException('光线不足，请换一处光斑');
          state.sunlight++;
          state.sunlightTotal++;
          state.remaining--;
          break;
        case 'nourish':
          if (members.length !== 1 || !state.sunlight)
            throw new BadRequestException('请确认目标和日光余额');
          if (mature(members[0]))
            throw new BadRequestException('伙伴已成熟，日光仍在背包');
          await tx.plantInstance.update({
            where: { id: members[0].id },
            data: { growthBonusSeconds: { increment: 60 } },
          });
          state.sunlight--;
          break;
        case 'observe':
          if (
            state.observed ||
            !(await tx.plantInstance.findFirst({ where, select: { id: true } }))
          )
            throw new BadRequestException('需要首位伙伴且尚未观察');
          state.observed = true;
          break;
        case 'turn':
          if (!state.observed || state.stamp)
            throw new BadRequestException('当前不能转动叶片');
          state.angle++;
          break;
        case 'start':
          if (
            !state.stamp ||
            state.battle?.result === 'playing' ||
            !members.every(mature)
          )
            throw new BadRequestException('请先修复小径，并选择成熟伙伴');
          state.battle = beginBattle(
            ids.map((id) => {
              const m = members.find((item) => item.id === id)!;
              return {
                id,
                name: m.nickname || m.species.chineseName,
                speciesId: m.speciesId,
              };
            }),
          );
          break;
        case 'equipDawn':
        case 'equipBase':
          if (
            members.length !== 1 ||
            members[0].speciesId !== sunflowerId ||
            !mature(members[0])
          )
            throw new BadRequestException('请选择一株成熟向日葵');
          if (action === 'equipDawn' && !state.dawnUnlocked)
            throw new BadRequestException('晨曦尚未解锁');
          if (
            (
              await tx.plantInstance.updateMany({
                where: {
                  id: members[0].id,
                  ownerUserId: userId,
                  status: 'ACTIVE',
                  speciesId: sunflowerId,
                },
                data: { dawnEquipped: action === 'equipDawn' },
              })
            ).count !== 1
          )
            throw new BadRequestException('请选择一株成熟向日葵');
          break;
        case 'forestBroad':
        case 'forestNeedle':
        case 'forestSplit':
          if (!state.stamp)
            throw new BadRequestException('请先取得第一章邮戳');
          if (state.forestStep >= 3)
            throw new BadRequestException('林冠已经复绿');
          if (forestOrder[state.forestStep] !== action)
            throw new BadRequestException('这片叶影还不该出现');
          state.forestStep++;
          break;
        default:
          if (!state.battle || state.battle.result !== 'playing')
            throw new BadRequestException('没有进行中的挑战');
          if (action === 'auto') autoBattle(state.battle);
          else playTurn(state.battle, action);
          if (state.battle.pollution === 0) state.cardBack = true;
      }
      // The chapter stamp and card back are permanent, single-owner unlocks.
      // forestStamp stays once forestStep reaches 3.
      const data = {
        revision: revision + 1,
        lastAction: hash,
        sunlight: state.sunlight,
        sunlightTotal: state.sunlightTotal,
        day: dayOf(now),
        collected: dailyLimit - state.remaining,
        observed: state.observed,
        angle: state.angle,
        forestStep: state.forestStep,
        cleared: state.cardBack,
        battle: state.battle ?? Prisma.DbNull,
      };
      return worldView(
        await tx.adventure.upsert({
          where: { userId },
          create: { userId, ...data },
          update: data,
        }),
        now,
      );
    });
  }
}
