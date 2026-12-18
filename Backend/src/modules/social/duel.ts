export type Face = { speciesId: string; name: string; mature: boolean };
export type Report = {
  seed: number;
  rules: number;
  winner: number;
  log: string[];
};

export function duel(teams: Face[][], seed: number): Report {
  const sides = teams.map((team) => ({
    units: team.map((face) => ({
      ...face,
      focus: 5,
      first: true,
      dodged: false,
      thorn: false,
    })),
    energy: 1,
    cursor: 0,
    shield: false,
  }));
  const log: string[] = [];
  let random = seed;
  for (let step = 0; step < 36; step++) {
    const side = (step + (seed % 2)) % 2;
    const own = sides[side],
      other = sides[1 - side];
    while (!own.units[own.cursor].focus) own.cursor = (own.cursor + 1) % 3;
    const actor = own.units[own.cursor];
    own.cursor = (own.cursor + 1) % 3;
    const targets = other.units.filter((unit) => unit.focus > 0);
    random = (Math.imul(1664525, random) + 1013904223) >>> 0;
    const target = targets[random % targets.length];
    let points = 2;
    let label = '净化';
    if (own.energy) {
      own.energy--;
      switch (actor.speciesId) {
        case 'spc_helianthus_annuus':
          own.energy += 2;
          label = '阳光馈赠 · 供能';
          break;
        case 'spc_opuntia_dillenii':
          own.shield = true;
          label = '荆棘屏障';
          break;
        case 'spc_taraxacum_mongolicum':
          own.cursor = own.units.indexOf(actor);
          label = '随风而行 · 抢先';
          break;
        case 'spc_rosa_rugosa':
          points += target.thorn ? 3 : 1;
          target.thorn = true;
          label = '绯红荆棘 · 连携';
          break;
        default:
          points++;
          label = '林间微光';
      }
    } else own.energy++;
    if (actor.first && actor.speciesId === 'spc_helianthus_annuus')
      own.energy++;
    actor.first = false;
    own.energy = Math.min(5, own.energy);
    if (other.shield) {
      other.shield = false;
      points = 0;
      label += ' · 对方屏障反击';
      actor.focus = Math.max(0, actor.focus - 1);
    } else if (
      !target.dodged &&
      target.speciesId === 'spc_taraxacum_mongolicum'
    ) {
      target.dodged = true;
      points--;
      label += ' · 随风减伤';
    }
    target.focus = Math.max(0, target.focus - points);
    log.push(
      (side === 0 ? '挑战方' : '防守方') +
        ' · ' +
        actor.name +
        ' ' +
        label +
        ' → ' +
        target.name +
        ' 剩余专注 ' +
        target.focus,
    );
    const defeated = sides.findIndex((s) => s.units.every((u) => !u.focus));
    if (defeated !== -1) return { seed, rules: 1, winner: 1 - defeated, log };
  }
  return { seed, rules: 1, winner: -1, log };
}
