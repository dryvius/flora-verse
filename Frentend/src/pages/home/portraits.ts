/** 物种 ID 到立绘类名。补图只改这里，不改伙伴档案。 */
export const speciesPortraits: Readonly<Record<string, string>> = {
  spc_helianthus_annuus: 'spc_helianthus_annuus',
  spc_opuntia_dillenii: 'spc_opuntia_dillenii',
  spc_taraxacum_mongolicum: 'spc_taraxacum_mongolicum',
  spc_rosa_rugosa: 'spc_rosa_rugosa',
  guide: 'guide',
}

export function portraitClass(species: string): string | undefined {
  if (!Object.hasOwn(speciesPortraits, species)) return undefined
  return speciesPortraits[species]
}
