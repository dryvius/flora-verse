import { describe, expect, it } from 'vitest';
import { duel } from './duel.js';

describe('预设阵容切磋', () => {
  it('同一个种子与阵容可以重放，不修改双方展示卡', () => {
    const teams = [
      ['spc_helianthus_annuus', 'spc_rosa_rugosa', 'spc_opuntia_dillenii'],
      ['spc_taraxacum_mongolicum', 'spc_opuntia_dillenii', 'spc_rosa_rugosa'],
    ].map((lineup) =>
      lineup.map((speciesId) => ({ speciesId, name: speciesId, mature: true })),
    );
    const original = structuredClone(teams);
    const report = duel(teams, 37);
    expect(duel(teams, 37)).toEqual(report);
    expect(teams).toEqual(original);
    expect(report.log.length).toBeLessThanOrEqual(36);
    expect(report.log.join(' ')).toContain('荆棘屏障');
    expect([-1, 0, 1]).toContain(report.winner);
  });
});
