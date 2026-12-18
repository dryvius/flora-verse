import { describe, expect, it } from 'vitest';
import { beginBattle, autoBattle, playTurn } from './battle.js';

const fighter = (speciesId: string) => ({
  id: speciesId,
  name: speciesId,
  speciesId,
});
describe('雾中的花圃', () => {
  it.each([
    'spc_helianthus_annuus',
    'spc_opuntia_dillenii',
    'spc_rosa_rugosa',
    'spc_taraxacum_mongolicum',
  ])('单个成熟伙伴 %s 可由向导补位通关', (species) => {
    const battle = beginBattle([fighter(species)]);
    expect(battle.team[1].id).toBe('guide');
    autoBattle(battle);
    expect(battle.result).toBe('won');
    expect(battle.pollution).toBe(0);
    expect(() => playTurn(battle, 'guard')).toThrow();
  });
  it('守护阻挡侵蚀，超出轮数失败', () => {
    const battle = beginBattle([fighter('spc_helianthus_annuus')]);
    for (let turn = 0; turn < 12; turn++) playTurn(battle, 'guard');
    expect(battle.result).toBe('lost');
    expect(battle.team[0].focus).toBe(3);
    expect(battle.energy).toBe(5);
  });
  it('屏障反击，荆棘持续，供能封顶', () => {
    const battle = beginBattle(
      ['spc_opuntia_dillenii', 'spc_rosa_rugosa', 'spc_helianthus_annuus'].map(
        fighter,
      ),
    );
    playTurn(battle, 'guard');
    expect(battle.pollution).toBe(16);
    playTurn(battle, 'skill');
    expect(battle.thorn).toBe(true);
    playTurn(battle, 'skill');
    expect(battle.energy).toBe(3);
    expect(battle.pollution).toBe(5);
  });
});
