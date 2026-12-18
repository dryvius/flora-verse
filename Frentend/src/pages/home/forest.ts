/** 第二章翡翠森林。没有 forestStep 与 forestStamp 的旧手札整章隐藏。 */
export const FOREST_BIRDS = '/static/forest-birds.wav'
export const FOREST_STAMP = '✦ 翡翠邮戳 · 永久收藏'
export const FOREST_WALK = '下次散步，让树荫带你走近叶子：看阔叶怎样铺开，针叶怎样收成一线，裂叶怎样分成几道。'

export type ForestAction = 'forestBroad' | 'forestNeedle' | 'forestSplit'
export type LeafShape = 'broad' | 'needle' | 'split'
export type ForestChapter = 'meadow' | 'forest'
export type CanopyStage = 0 | 1 | 2 | 3
export type ForestMood = 'sunny' | 'rainy' | 'night'

export type ForestWorld = {
  stamp?: boolean
  cardBack?: boolean
  forestStep?: number
  forestStamp?: boolean
}

export type LeafChoice = {
  shape: LeafShape
  action: ForestAction
  name: string
}

export type ForestAttempt =
  | { accepted: true; action: ForestAction }
  | { accepted: false; explain: string }

export type ForestLight = {
  mood: ForestMood
  mark: string
  clue: string
}

export type ForestReward = {
  stamp: string
  walk: string
  birds: string
}

export type ChapterTab = {
  id: ForestChapter
  title: string
  detail: string
  open: boolean
}

export const LEAVES: readonly LeafChoice[] = [
  { shape: 'broad', action: 'forestBroad', name: '阔叶' },
  { shape: 'needle', action: 'forestNeedle', name: '针叶' },
  { shape: 'split', action: 'forestSplit', name: '裂叶' },
]

const ANSWERS: readonly ForestAction[] = ['forestBroad', 'forestNeedle', 'forestSplit']
const HINTS: readonly string[] = [
  '这一步的树荫圆而满，走近看铺开的阔叶。',
  '这一步的树荫只剩细线，走近看收成针的针叶。',
  '这一步的树荫裂成几道，走近看分开的裂叶。',
]
const SHADOWS: readonly string[] = ['宽圆的叶影', '细长的针影', '裂成几道的叶影']

const MISS: Record<string, string> = {
  '0:needle': '地上是一团圆影。看看叶子铺得满不满，细线盖不住这一整团。',
  '0:split': '裂叶会分成几道。先看叶子是不是一整片铺开，有没有裂开。',
  '1:broad': '这一步地上是细线。阔叶铺得太满，去找细得像针的叶子。',
  '1:split': '地上的针影又细又直。裂叶的分叉比针影宽，顺着细线看没有分叉的叶子。',
  '2:broad': '叶缝已经裂开。圆圆的叶子填不平这些缝，顺着缝看它分成了几片。',
  '2:needle': '裂开的那几指比针影宽。看看分叉的地方，太细的叶子对不上。',
}

export function forestOffered(world: ForestWorld | undefined): boolean {
  if (!world) return false
  return typeof world.forestStep === 'number'
    && Number.isFinite(world.forestStep)
    && typeof world.forestStamp === 'boolean'
}

export function meadowReady(world: ForestWorld | undefined): boolean {
  return world?.stamp === true
}

export function forestEntered(world: ForestWorld | undefined): boolean {
  return forestOffered(world) && meadowReady(world)
}

export function forestLocked(world: ForestWorld | undefined): boolean {
  return forestOffered(world) && !meadowReady(world)
}

export function forestComplete(world: ForestWorld | undefined): boolean {
  return forestOffered(world) && world?.forestStamp === true
}

export function forestStep(world: ForestWorld | undefined): 0 | 1 | 2 {
  return clampStep(world?.forestStep)
}

export function canopyStage(world: ForestWorld | undefined): CanopyStage {
  if (!forestEntered(world) || !world) return 0
  if (world.forestStamp === true) return 3
  return forestStep(world)
}

export function forestAct(world: ForestWorld | undefined, shape: LeafShape): ForestAttempt {
  if (!forestOffered(world) || !world) {
    return { accepted: false, explain: '这一章还没有写进手札。' }
  }
  if (!meadowReady(world)) {
    return { accepted: false, explain: '先让初芽小径复绿，再进森林。' }
  }
  if (world.forestStamp === true) {
    return { accepted: false, explain: '林冠已经复绿，翡翠邮戳留在手札里。' }
  }
  const step = forestStep(world)
  const leaf = LEAVES.find((item): boolean => item.shape === shape)
  if (!leaf || leaf.action !== answerAt(step)) {
    return { accepted: false, explain: missLine(step, shape) }
  }
  return { accepted: true, action: leaf.action }
}

export function forestPayload(action: ForestAction): { action: ForestAction } {
  return { action }
}

export function forestGuide(world: ForestWorld | undefined): string {
  if (!forestOffered(world)) return '手札里还没有翡翠森林这一章。'
  if (!meadowReady(world)) return '向导青芽说：初芽小径还没复绿。先把小径走绿，再回来看林缘。不必净化花圃，也不需要定位。'
  if (world?.forestStamp === true) return '向导青芽把翡翠邮戳夹进手札。它是永久的，鸟鸣留在林冠上。'
  return `向导青芽指着树荫：${hintAt(forestStep(world))}不用出门，也不需要定位。`
}

export function forestMood(weather: string): ForestMood {
  if (weather === '雨景') return 'rainy'
  if (weather === '夜间') return 'night'
  return 'sunny'
}

export function forestSceneCopy(world: ForestWorld | undefined, weather: string): ForestLight {
  const mood = forestMood(weather)
  const mark = moodMark(mood)
  if (!forestEntered(world)) {
    if (mood === 'rainy') return { mood, mark, clue: '林缘还盖着一层雨。小径复绿后，就能走进去看叶子。这是模拟，不读取定位。' }
    if (mood === 'night') return { mood, mark, clue: '夜间的林缘静着。小径复绿后，就能进来看叶子。这是模拟，不读取定位。' }
    return { mood, mark, clue: '林缘的天色亮着。初芽邮戳在手，就能走进去看树荫。这是模拟，不读取定位。' }
  }
  if (forestComplete(world)) {
    if (mood === 'rainy') return { mood, mark, clue: '雨滴从复绿的林冠上滑下来，叶子被洗得发亮。这是模拟，不读取定位。' }
    if (mood === 'night') return { mood, mark, clue: '夜色里，复绿的林冠仍是翡翠色。这是模拟，不读取定位。' }
    return { mood, mark, clue: '阳光穿过已经复绿的林冠，叶隙一格格发亮。这是模拟，不读取定位。' }
  }
  const shadow = shadowAt(forestStep(world))
  if (mood === 'rainy') return { mood, mark, clue: `雨滴贴着${shadow}连成一串亮点。顺着亮点走近，看叶子本身的形状。这是模拟，不读取定位。` }
  if (mood === 'night') return { mood, mark, clue: `月光只描出${shadow}的轮廓。轮廓引你走近，再看叶子本身。这是模拟，不读取定位。` }
  return { mood, mark, clue: `叶隙光把${shadow}切得清楚。看清形状后，走近叶子核对。这是模拟，不读取定位。` }
}

export function forestReward(world: ForestWorld | undefined): ForestReward | undefined {
  if (!forestComplete(world) || !meadowReady(world)) return undefined
  return { stamp: FOREST_STAMP, walk: FOREST_WALK, birds: FOREST_BIRDS }
}

export function campMeadowLabel(world: { cardBack?: boolean; stamp?: boolean } | undefined): string {
  if (world?.cardBack) return '花圃已复色'
  if (world?.stamp) return '小径已复绿'
  return '查看地图'
}

export function campForestLabel(world: ForestWorld | undefined): string | undefined {
  if (!forestOffered(world) || !world) return undefined
  if (!meadowReady(world)) return '初芽邮戳后可进入'
  if (world.forestStamp === true) return '翡翠邮戳 · 林冠已复绿'
  return `林冠 ${forestStep(world)} / 3`
}

export function chapterTabs(world: ForestWorld | undefined): ChapterTab[] {
  const meadow: ChapterTab = {
    id: 'meadow',
    title: '第一章 · 初芽原野',
    detail: campMeadowLabel(world),
    open: true,
  }
  if (!forestOffered(world)) return [meadow]
  return [meadow, {
    id: 'forest',
    title: '第二章 · 翡翠森林',
    detail: campForestLabel(world) ?? '',
    open: meadowReady(world),
  }]
}

export function shownChapter(selected: ForestChapter, world: ForestWorld | undefined): ForestChapter {
  if (selected === 'forest' && forestEntered(world)) return 'forest'
  return 'meadow'
}

function clampStep(step: number | undefined): 0 | 1 | 2 {
  if (typeof step !== 'number' || !Number.isFinite(step)) return 0
  return Math.min(2, Math.max(0, Math.floor(step))) as 0 | 1 | 2
}

function answerAt(step: 0 | 1 | 2): ForestAction {
  return ANSWERS[step] ?? 'forestBroad'
}

function hintAt(step: 0 | 1 | 2): string {
  return HINTS[step] ?? HINTS[0] ?? ''
}

function shadowAt(step: 0 | 1 | 2): string {
  return SHADOWS[step] ?? SHADOWS[0] ?? ''
}

function missLine(step: 0 | 1 | 2, shape: LeafShape): string {
  const detail = MISS[`${step}:${shape}`] ?? '再看一眼叶子：是铺开的一团、收成的一线，还是裂开的几道。'
  return `${detail}解释留在这一页，没有消耗日光，也没有提交。`
}

function moodMark(mood: ForestMood): string {
  if (mood === 'rainy') return '模拟 · 雨景'
  if (mood === 'night') return '模拟 · 夜间'
  return '模拟 · 晴天'
}
