import { BadRequestException } from '@nestjs/common';

const skills: Record<string, string> = {
  spc_helianthus_annuus: '阳光馈赠',
  spc_opuntia_dillenii: '荆棘屏障',
  spc_taraxacum_mongolicum: '随风而行',
  spc_rosa_rugosa: '绯红荆棘',
};

export type Fighter = {
  id: string;
  name: string;
  speciesId: string;
  skill: string;
  focus: number;
  acted: boolean;
  dodged: boolean;
};
export type Battle = {
  team: Fighter[];
  pollution: number;
  energy: number;
  thorn: boolean;
  round: number;
  actor: number;
  target: number;
  result: 'playing' | 'won' | 'lost';
  log: string[];
};

export function beginBattle(
  members: { id: string; name: string; speciesId: string }[],
): Battle {
  if (!members.length || members.length > 3)
    throw new BadRequestException('请选择一至三位成熟伙伴');
  const lineup = [...members];
  if (lineup.length < 3)
    lineup.push({ id: 'guide', name: '向导 · 青芽', speciesId: 'guide' });
  return {
    team: lineup.map((member) => ({
      ...member,
      skill: skills[member.speciesId] ?? '林间微光',
      focus: 3,
      acted: false,
      dodged: false,
    })),
    pollution: 18,
    energy: 1,
    thorn: false,
    round: 1,
    actor: 0,
    target: 0,
    result: 'playing',
    log: [],
  };
}

function nextAvailable(team: Fighter[], index: number) {
  for (let offset = 1; offset <= team.length; offset++) {
    const next = (index + offset) % team.length;
    if (team[next].focus > 0) return next;
  }
  return -1;
}

export function playTurn(b: Battle, command: 'cleanse' | 'guard' | 'skill') {
  if (b.result !== 'playing') throw new BadRequestException('本场已结算');
  const actor = b.team[b.actor];
  const target = b.team[b.target];
  let damage = 0;
  let shield = false;
  let advance = false;
  if (command === 'cleanse') {
    damage = 3;
    b.energy++;
  } else if (command === 'guard') {
    shield = true;
    b.energy++;
  } else {
    if (!b.energy) throw new BadRequestException('需要一点能量');
    b.energy--;
    switch (actor.speciesId) {
      case 'spc_helianthus_annuus':
        damage = 4;
        b.energy += 2;
        break;
      case 'spc_opuntia_dillenii':
        shield = true;
        damage = 3;
        break;
      case 'spc_taraxacum_mongolicum':
        advance = true;
        damage = 4;
        break;
      case 'spc_rosa_rugosa':
        damage = b.thorn ? 7 : 5;
        b.thorn = true;
        break;
      default:
        damage = 4;
    }
  }
  if (!actor.acted && actor.speciesId === 'spc_helianthus_annuus') b.energy++;
  actor.acted = true;
  b.energy = Math.min(5, b.energy);
  if (shield && actor.speciesId === 'spc_opuntia_dillenii') damage += 2;
  if (b.thorn) damage++;
  const action =
    command === 'cleanse' ? '净化' : command === 'guard' ? '守护' : actor.skill;
  const points = Math.min(b.pollution, damage);
  b.pollution -= points;
  let effect = '';
  if (b.pollution === 0) b.result = 'won';
  else if (shield) effect = '屏障挡住了侵蚀';
  else if (advance) effect = '队友抢先行动，避开侵蚀';
  else if (target.speciesId === 'spc_taraxacum_mongolicum' && !target.dodged) {
    target.dodged = true;
    effect = '蒲公英随风避开侵蚀';
  } else {
    target.focus--;
    effect = target.name + (target.focus ? ' 专注 −1' : ' 暂时休息');
  }
  b.log.push(
    '第' +
      b.round +
      '轮 · ' +
      actor.name +
      '使用' +
      action +
      '，污染 −' +
      points +
      (effect ? '，' + effect : ''),
  );
  if (b.result === 'won') return;
  const next = nextAvailable(b.team, b.actor);
  if (next < 0 || b.round >= 12) {
    b.result = 'lost';
    return;
  }
  b.actor = next;
  b.target = nextAvailable(b.team, b.target);
  b.round++;
}

export function autoBattle(b: Battle) {
  while (b.result === 'playing')
    playTurn(b, b.energy > 0 ? 'skill' : 'cleanse');
}
