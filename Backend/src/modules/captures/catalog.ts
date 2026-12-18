/**
 * 基础图鉴只通过追加批次发布。重复物种归入最早批次，
 * 调用方传入当前可见 ID（物种、属、科均为 ACTIVE）后，才计入该批分母。
 * 版本纪念章按追加顺序累积去重后的完整发布物种；下架不缩小该集合。
 * 空批次，或没有新物种的批次，不颁发纪念章。
 * 开发预演不写入 CATALOG_BATCHES。仅当 NODE_ENV 明确为 development 或 test，
 * 且 FLORA_CATALOG_PREVIEW 为 "1" 时，resolveCatalog 才在副本上追加第二批。
 */
export interface CatalogBatch {
  version: number;
  speciesIds: readonly string[];
}

export interface VisibleCatalogBatch {
  version: number;
  speciesIds: string[];
}

export interface PublishedCatalog {
  catalogVersion: number;
  batches: VisibleCatalogBatch[];
}

/** 某一版纪念章应收的物种。speciesIds 含该版为止的全部已发布物种。 */
export interface CatalogBadgeRequirement {
  version: number;
  speciesIds: string[];
}

export const CATALOG_BATCHES: readonly CatalogBatch[] = [
  {
    version: 1,
    speciesIds: [
      'spc_helianthus_annuus',
      'spc_opuntia_dillenii',
      'spc_taraxacum_mongolicum',
      'spc_rosa_rugosa',
    ],
  },
];

/** 种子中的绿萝、吊兰、虎皮兰、龟背竹。只用于开发预演，不进入正式批次。 */
export const CATALOG_PREVIEW_BATCH: CatalogBatch = {
  version: 2,
  speciesIds: [
    'spc_epipremnum_aureum',
    'spc_chlorophytum_comosum',
    'spc_dracaena_trifasciata',
    'spc_monstera_deliciosa',
  ],
};

export interface CatalogEnv {
  NODE_ENV?: string;
  FLORA_CATALOG_PREVIEW?: string;
}

export interface ResolvedCatalog {
  catalogPreview: boolean;
  batches: readonly CatalogBatch[];
}

export interface CatalogSpeciesView {
  id: string;
  chineseName: string;
  scientificName: string;
  commonNames: string[];
  description: string;
  features: string[];
}

export function catalogPreviewEnabled(env: CatalogEnv = process.env): boolean {
  return (
    (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') &&
    env.FLORA_CATALOG_PREVIEW === '1'
  );
}

export function resolveCatalog(env: CatalogEnv = process.env): ResolvedCatalog {
  const catalogPreview = catalogPreviewEnabled(env);
  return {
    catalogPreview,
    batches: catalogPreview
      ? [...CATALOG_BATCHES, CATALOG_PREVIEW_BATCH]
      : CATALOG_BATCHES,
  };
}

export function toJournalSpecies(row: {
  id: string;
  chineseName: string;
  scientificName: string;
  commonNames: unknown;
  description: string;
  characteristics: unknown;
}): CatalogSpeciesView {
  return {
    id: row.id,
    chineseName: row.chineseName,
    scientificName: row.scientificName,
    commonNames: onlyStrings(row.commonNames),
    description: row.description,
    features: notableFeatures(row.characteristics),
  };
}

function notableFeatures(characteristics: unknown): string[] {
  if (
    characteristics === null ||
    typeof characteristics !== 'object' ||
    Array.isArray(characteristics)
  ) {
    return [];
  }
  return onlyStrings(
    (characteristics as { notableFeatures?: unknown }).notableFeatures,
  );
}

function onlyStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function catalogSpeciesIds(
  batches: readonly CatalogBatch[] = CATALOG_BATCHES,
): string[] {
  return walk(batches, () => true).flatMap((batch) => batch.speciesIds);
}

export function visibleCatalog(
  activeIds: Iterable<string>,
  batches: readonly CatalogBatch[] = CATALOG_BATCHES,
): PublishedCatalog {
  const active = new Set(activeIds);
  const latest = batches[batches.length - 1];
  return {
    catalogVersion: latest?.version ?? 0,
    batches: walk(batches, (id) => active.has(id)),
  };
}

export function catalogBadgeRequirements(
  batches: readonly CatalogBatch[] = CATALOG_BATCHES,
): CatalogBadgeRequirement[] {
  const speciesIds: string[] = [];
  const requirements: CatalogBadgeRequirement[] = [];
  for (const batch of walk(batches, () => true)) {
    if (batch.speciesIds.length === 0) continue;
    speciesIds.push(...batch.speciesIds);
    requirements.push({ version: batch.version, speciesIds: [...speciesIds] });
  }
  return requirements;
}

export function earnedCatalogVersions(
  collectedIds: Iterable<string>,
  batches: readonly CatalogBatch[] = CATALOG_BATCHES,
): number[] {
  const collected = new Set(collectedIds);
  return catalogBadgeRequirements(batches)
    .filter((requirement) =>
      requirement.speciesIds.every((id) => collected.has(id)),
    )
    .map((requirement) => requirement.version);
}

function walk(
  batches: readonly CatalogBatch[],
  accept: (id: string) => boolean,
): VisibleCatalogBatch[] {
  const seen = new Set<string>();
  return batches.map((batch) => {
    const speciesIds: string[] = [];
    for (const id of batch.speciesIds) {
      if (!accept(id) || seen.has(id)) continue;
      seen.add(id);
      speciesIds.push(id);
    }
    return { version: batch.version, speciesIds };
  });
}
