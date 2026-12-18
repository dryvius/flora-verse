import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type {
  Prisma,
  FriendLink,
  SocialSession,
} from '../../generated/prisma/client.js';
import { growth } from '../adventure/adventure.js';
import { duel, type Report, type Face } from './duel.js';

type Tx = Prisma.TransactionClient;
export type Access = { display: string[]; defense: string[]; muted: boolean };
export type Contents = {
  teams: Face[][];
  flowers: { side: number; color: string; face: Face }[];
  steps: string[];
  report?: Report;
};
export const inactive = () =>
  new ConflictException('邀请已失效或进度有变化，请刷新');
export const invalid = () =>
  new BadRequestException('请检查伙伴归属、数量、成熟状态或颜色');
export const settings = (): Access[] =>
  [0, 1].map(() => ({ display: [], defense: [], muted: false }));
export function status(s: SocialSession) {
  return ['invited', 'active'].includes(s.status) &&
    s.expiresAt.getTime() <= Date.now()
    ? 'expired'
    : s.status;
}

export async function faces(
  tx: Tx,
  userId: string,
  ids: string[],
  size?: number,
) {
  if (size !== undefined && ids.length !== size) throw invalid();
  if (!ids.length) return [];
  const items = await tx.plantInstance.findMany({
    where: { ownerUserId: userId, id: { in: ids }, status: 'ACTIVE' },
    select: {
      id: true,
      speciesId: true,
      species: { select: { chineseName: true } },
      growthBonusSeconds: true,
      capturedAt: true,
    },
  });
  if (items.length !== ids.length) throw invalid();
  return ids.map((id) => {
    const item = items.find((i) => i.id === id);
    if (!item) throw invalid();
    const mature =
      growth(item.capturedAt, item.growthBonusSeconds, Date.now()) === 100;
    if (size && !mature) throw invalid();
    return {
      speciesId: item.speciesId,
      name: item.species.chineseName,
      mature,
    };
  });
}

export type SessionAction =
  'flowers' | 'marsh' | 'duel' | 'join' | 'decline' | 'exit' | 'fill' | 'move';
export async function sessionAction(
  tx: Tx,
  link: FriendLink,
  side: number,
  action: SessionAction,
  ids: string[],
  sessionId: string,
  choice: string,
) {
  const owners = [link.hostId, link.guestId];
  const owner = owners[side];
  const linkId = link.id;
  const expiresAt = new Date(Date.now() + 72 * 3600000);
  if (action === 'flowers' || action === 'marsh' || action === 'duel') {
    const payload: Contents = { teams: [[], []], flowers: [], steps: [] };
    if (action === 'duel') {
      const access = link.settings as Access[];
      payload.teams[0] = await faces(tx, owner, ids, 3);
      payload.teams[1] = await faces(
        tx,
        owners[1 - side],
        access[1 - side].defense,
        3,
      );
      payload.report = duel(payload.teams, randomInt(0x100000000));
    } else {
      if (
        await tx.socialSession.findFirst({
          where: {
            linkId,
            kind: action,
            status: { in: ['invited', 'active'] },
            expiresAt: { gt: new Date() },
          },
        })
      )
        throw inactive();
      if (action === 'marsh')
        payload.teams[side] = await faces(tx, owner, ids, 2);
    }
    await tx.socialSession.create({
      data: {
        kind: action,
        linkId,
        starter: side,
        status: action === 'duel' ? 'done' : 'invited',
        payload,
        expiresAt,
      },
    });
    return;
  }
  const session = await tx.socialSession.findFirst({
    where: { id: sessionId, linkId },
  });
  if (!session || !['invited', 'active'].includes(status(session)))
    throw inactive();
  const payload = session.payload as Contents;
  let next = session.status;
  if (action === 'exit') {
    next = 'cancelled';
  } else if (session.status === 'invited') {
    if (session.starter === side || !['join', 'decline'].includes(action))
      throw inactive();
    next = action === 'join' ? 'active' : 'declined';
    if (next === 'active' && session.kind === 'marsh')
      payload.teams[side] = await faces(tx, owner, ids, 2);
  } else if (action === 'fill' && session.kind === 'flowers') {
    if (ids.length !== 1) throw invalid();
    const [face] = await faces(tx, owner, ids);
    const color =
      face.speciesId === 'spc_rosa_rugosa'
        ? '红色'
        : ['spc_helianthus_annuus', 'spc_taraxacum_mongolicum'].includes(
              face.speciesId,
            )
          ? '黄色'
          : '';
    if (
      !color ||
      payload.flowers.some((f) => f.side === side || f.color === color)
    )
      throw invalid();
    payload.flowers.push({ side, color, face });
    if (payload.flowers.length === 2) next = 'done';
  } else if (action === 'move' && session.kind === 'marsh') {
    const step = payload.steps.length;
    const options = step === 0 ? ['点亮雾灯', '拨开芦苇'] : ['木栈道', '石桥'];
    if ((session.starter + step) % 2 !== side || !options.includes(choice))
      throw inactive();
    payload.steps.push(choice);
    if (step === 1) next = 'done';
  } else throw inactive();
  await tx.socialSession.update({
    where: { id: sessionId },
    data: { status: next, payload },
  });
  if (next === 'done') {
    await tx.keepsake.createMany({
      data: owners.map((userId) => ({ userId, sessionId, kind: session.kind })),
      skipDuplicates: true,
    });
  }
}
