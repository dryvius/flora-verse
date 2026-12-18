import { describe, expect, it } from 'vitest';
import {
  CATALOG_BATCHES,
  CATALOG_PREVIEW_BATCH,
  catalogBadgeRequirements,
  catalogPreviewEnabled,
  catalogSpeciesIds,
  earnedCatalogVersions,
  resolveCatalog,
  toJournalSpecies,
  visibleCatalog,
  type CatalogBatch,
} from './catalog.js';

const originalFour = [
  'spc_helianthus_annuus',
  'spc_opuntia_dillenii',
  'spc_taraxacum_mongolicum',
  'spc_rosa_rugosa',
] as const;
const clover = 'spc_trifolium_repens';
const foxtail = 'spc_setaria_viridis';

function withSecondBatch(speciesIds: readonly string[]): CatalogBatch[] {
  return [
    { version: 1, speciesIds: originalFour },
    { version: 2, speciesIds },
  ];
}

describe('published base catalog', () => {
  it('keeps the original four species on batch 1', () => {
    expect(CATALOG_BATCHES[0]?.speciesIds).toEqual([
      'spc_helianthus_annuus',
      'spc_opuntia_dillenii',
      'spc_taraxacum_mongolicum',
      'spc_rosa_rugosa',
    ]);
    expect(
      visibleCatalog(originalFour).batches.find((batch) => batch.version === 1)
        ?.speciesIds,
    ).toEqual([
      'spc_helianthus_annuus',
      'spc_opuntia_dillenii',
      'spc_taraxacum_mongolicum',
      'spc_rosa_rugosa',
    ]);
    expect(
      catalogSpeciesIds([{ version: 1, speciesIds: originalFour }]),
    ).toEqual([
      'spc_helianthus_annuus',
      'spc_opuntia_dillenii',
      'spc_taraxacum_mongolicum',
      'spc_rosa_rugosa',
    ]);
  });

  it('appends a second batch and leaves the first batch in place', () => {
    const batches = withSecondBatch([clover]);
    expect(visibleCatalog([...originalFour, clover], batches)).toEqual({
      catalogVersion: 2,
      batches: [
        { version: 1, speciesIds: [...originalFour] },
        { version: 2, speciesIds: [clover] },
      ],
    });
  });

  it('assigns a repeated species to the earliest batch only', () => {
    const sunflower = 'spc_helianthus_annuus';
    const batches = withSecondBatch([sunflower, clover, clover]);
    const published = visibleCatalog(
      [...originalFour, sunflower, clover],
      batches,
    );
    expect(published.batches[0]?.speciesIds).toEqual([...originalFour]);
    expect(published.batches[1]?.speciesIds).toEqual([clover]);
    expect(catalogSpeciesIds(batches)).toEqual([...originalFour, clover]);
  });

  it('drops delisted species without moving the catalog version', () => {
    const rose = 'spc_rosa_rugosa';
    const stillActive = originalFour.filter((id) => id !== rose);
    const batches = withSecondBatch([clover, foxtail]);
    expect(visibleCatalog([...stillActive, clover], batches)).toEqual({
      catalogVersion: 2,
      batches: [
        { version: 1, speciesIds: stillActive },
        { version: 2, speciesIds: [clover] },
      ],
    });
    expect(catalogBadgeRequirements(batches)).toEqual([
      { version: 1, speciesIds: [...originalFour] },
      { version: 2, speciesIds: [...originalFour, clover, foxtail] },
    ]);
    expect(
      earnedCatalogVersions([...stillActive, clover, foxtail], batches),
    ).toEqual([]);
    expect(earnedCatalogVersions([...originalFour, clover], batches)).toEqual([
      1,
    ]);
    expect(
      earnedCatalogVersions([...originalFour, clover, foxtail], batches),
    ).toEqual([1, 2]);
  });

  it('ignores active species that were never published', () => {
    const published = visibleCatalog([...originalFour, foxtail]);
    expect(
      published.batches.find((batch) => batch.version === 1)?.speciesIds,
    ).toEqual([...originalFour]);
  });
});

describe('catalog version badges', () => {
  it('requires every cumulative published species before awarding that version', () => {
    const batches = withSecondBatch([clover]);
    expect(catalogBadgeRequirements(batches)).toEqual([
      { version: 1, speciesIds: [...originalFour] },
      { version: 2, speciesIds: [...originalFour, clover] },
    ]);
    expect(earnedCatalogVersions([], batches)).toEqual([]);
    expect(earnedCatalogVersions([clover], batches)).toEqual([]);
    expect(earnedCatalogVersions(originalFour.slice(0, 3), batches)).toEqual(
      [],
    );
    expect(
      earnedCatalogVersions([...originalFour, originalFour[0]], batches),
    ).toEqual([1]);
    expect(earnedCatalogVersions([...originalFour, clover], batches)).toEqual([
      1, 2,
    ]);
    expect(earnedCatalogVersions(originalFour)).toEqual([1]);
    expect(earnedCatalogVersions(originalFour.slice(0, 3))).toEqual([]);
  });

  it('awards nothing for an empty batch or a batch without new species', () => {
    const batches: CatalogBatch[] = [
      { version: 1, speciesIds: originalFour },
      { version: 2, speciesIds: [] },
      {
        version: 3,
        speciesIds: ['spc_helianthus_annuus', 'spc_helianthus_annuus'],
      },
      { version: 4, speciesIds: [clover, clover] },
    ];
    expect(
      catalogBadgeRequirements(batches).map((item) => item.version),
    ).toEqual([1, 4]);
    expect(catalogBadgeRequirements(batches)[1]?.speciesIds).toEqual([
      ...originalFour,
      clover,
    ]);
    expect(earnedCatalogVersions(originalFour, batches)).toEqual([1]);
    expect(earnedCatalogVersions([...originalFour, clover], batches)).toEqual([
      1, 4,
    ]);
  });

  it('keeps an earlier badge after a later batch is appended', () => {
    const batches: CatalogBatch[] = [
      ...withSecondBatch([clover]),
      { version: 3, speciesIds: [foxtail] },
    ];
    expect(earnedCatalogVersions(originalFour, batches)).toEqual([1]);
    expect(
      earnedCatalogVersions([...originalFour, clover, foxtail], batches),
    ).toEqual([1, 2, 3]);
  });
});

const previewFour = [
  'spc_epipremnum_aureum',
  'spc_chlorophytum_comosum',
  'spc_dracaena_trifasciata',
  'spc_monstera_deliciosa',
] as const;

describe('catalog preview switch', () => {
  it('turns on only for development or test when the flag is exactly 1', () => {
    expect(
      catalogPreviewEnabled({
        NODE_ENV: 'development',
        FLORA_CATALOG_PREVIEW: '1',
      }),
    ).toBe(true);
    expect(
      catalogPreviewEnabled({ NODE_ENV: 'test', FLORA_CATALOG_PREVIEW: '1' }),
    ).toBe(true);
    expect(
      resolveCatalog({ NODE_ENV: 'development', FLORA_CATALOG_PREVIEW: '1' })
        .catalogPreview,
    ).toBe(true);
    expect(
      resolveCatalog({ NODE_ENV: 'test', FLORA_CATALOG_PREVIEW: '1' })
        .catalogPreview,
    ).toBe(true);
  });

  it('stays off in production and for any other environment or flag', () => {
    const disabled = [
      { NODE_ENV: 'production', FLORA_CATALOG_PREVIEW: '1' },
      { NODE_ENV: 'development', FLORA_CATALOG_PREVIEW: '0' },
      { NODE_ENV: 'development', FLORA_CATALOG_PREVIEW: 'true' },
      { NODE_ENV: 'development' },
      { NODE_ENV: 'test', FLORA_CATALOG_PREVIEW: '' },
      { FLORA_CATALOG_PREVIEW: '1' },
      { NODE_ENV: '', FLORA_CATALOG_PREVIEW: '1' },
      { NODE_ENV: 'Development', FLORA_CATALOG_PREVIEW: '1' },
      { NODE_ENV: 'staging', FLORA_CATALOG_PREVIEW: '1' },
    ];
    for (const env of disabled) {
      const resolved = resolveCatalog(env);
      expect(catalogPreviewEnabled(env)).toBe(false);
      expect(resolved.catalogPreview).toBe(false);
      expect(resolved.batches).toBe(CATALOG_BATCHES);
    }
    expect(CATALOG_BATCHES).toEqual([
      { version: 1, speciesIds: [...originalFour] },
    ]);
    expect(CATALOG_PREVIEW_BATCH.speciesIds).toEqual([...previewFour]);
  });
});

describe('catalog preview publication', () => {
  const preview = resolveCatalog({
    NODE_ENV: 'development',
    FLORA_CATALOG_PREVIEW: '1',
  });

  it('appends the seeded second batch without changing the official batches', () => {
    expect(preview.catalogPreview).toBe(true);
    expect(preview.batches).toEqual([
      { version: 1, speciesIds: [...originalFour] },
      { version: 2, speciesIds: [...previewFour] },
    ]);
    expect(CATALOG_BATCHES).toHaveLength(1);
    expect(catalogSpeciesIds(preview.batches)).toEqual([
      ...originalFour,
      ...previewFour,
    ]);
    expect(catalogSpeciesIds()).toEqual([...originalFour]);
  });

  it('filters inactive preview species and still calculates every catalog field from that batch', () => {
    const active = [...originalFour, previewFour[0], previewFour[3]];
    expect(visibleCatalog(active, preview.batches)).toEqual({
      catalogVersion: 2,
      batches: [
        { version: 1, speciesIds: [...originalFour] },
        { version: 2, speciesIds: [previewFour[0], previewFour[3]] },
      ],
    });
    expect(catalogBadgeRequirements(preview.batches)).toEqual([
      { version: 1, speciesIds: [...originalFour] },
      { version: 2, speciesIds: [...originalFour, ...previewFour] },
    ]);
  });

  it('keeps the original chapter when the preview batch is absent or incomplete', () => {
    const production = resolveCatalog({
      NODE_ENV: 'production',
      FLORA_CATALOG_PREVIEW: '1',
    });
    expect(earnedCatalogVersions(originalFour, production.batches)).toEqual([
      1,
    ]);
    expect(
      earnedCatalogVersions(
        [...originalFour, ...previewFour],
        production.batches,
      ),
    ).toEqual([1]);
    expect(catalogBadgeRequirements()).toEqual([
      { version: 1, speciesIds: [...originalFour] },
    ]);
    expect(earnedCatalogVersions(originalFour, preview.batches)).toEqual([1]);
    expect(earnedCatalogVersions([...previewFour], preview.batches)).toEqual(
      [],
    );
    expect(
      earnedCatalogVersions([...originalFour, ...previewFour], preview.batches),
    ).toEqual([1, 2]);
    expect(earnedCatalogVersions(originalFour)).toEqual([1]);
  });
});

describe('journal species cleaning', () => {
  const row = {
    id: 'spc_epipremnum_aureum',
    chineseName: '绿萝',
    scientificName: 'Epipremnum aureum',
    description: '常见室内藤本观叶植物。',
  };

  it('keeps only string common names and notable features', () => {
    expect(
      toJournalSpecies({
        ...row,
        commonNames: ['黄金葛', 1, null, '绿萝', { name: 'x' }, true],
        characteristics: {
          leafShape: '心形',
          notableFeatures: ['叶面常有黄绿色斑纹', 2, null, '气生根明显', false, {}],
        },
      }),
    ).toEqual({
      ...row,
      commonNames: ['黄金葛', '绿萝'],
      features: ['叶面常有黄绿色斑纹', '气生根明显'],
    });
  });

  it('returns empty lists when characteristics or names are not string arrays', () => {
    expect(
      toJournalSpecies({
        ...row,
        commonNames: '黄金葛',
        characteristics: null,
      }),
    ).toMatchObject({ commonNames: [], features: [] });
    expect(
      toJournalSpecies({
        ...row,
        commonNames: { values: ['黄金葛'] },
        characteristics: ['叶面常有黄绿色斑纹'],
      }).features,
    ).toEqual([]);
    expect(
      toJournalSpecies({
        ...row,
        commonNames: [],
        characteristics: { notableFeatures: '气生根明显' },
      }),
    ).toMatchObject({ commonNames: [], features: [] });
    expect(
      toJournalSpecies({
        ...row,
        commonNames: [],
        characteristics: { leafShape: '心形' },
      }).features,
    ).toEqual([]);
  });
});
