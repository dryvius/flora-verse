import { describe, expect, it } from 'vitest'
import {
  FOREST_BIRDS,
  LEAVES,
  campForestLabel,
  campMeadowLabel,
  canopyStage,
  chapterTabs,
  forestAct,
  forestGuide,
  forestOffered,
  forestPayload,
  forestReward,
  forestSceneCopy,
  forestStep,
  shownChapter,
  type ForestWorld,
} from './forest'

const open: ForestWorld = { stamp: true, cardBack: false, forestStep: 0, forestStamp: false }

describe('翡翠森林', () => {
  it('旧手札没有成对字段时隐藏第二章，也不改第一章入口文案', () => {
    expect(forestOffered(undefined)).toBe(false)
    expect(forestOffered({ stamp: true, cardBack: true })).toBe(false)
    expect(forestOffered({ stamp: true, forestStep: 1 })).toBe(false)
    expect(forestOffered({ stamp: true, forestStamp: false })).toBe(false)
    expect(forestOffered({ forestStep: Number.NaN, forestStamp: false })).toBe(false)
    expect(forestOffered({ forestStep: Number.POSITIVE_INFINITY, forestStamp: true })).toBe(false)
    expect(forestOffered(open)).toBe(true)
    expect(chapterTabs({ stamp: true, cardBack: true })).toEqual([
      { id: 'meadow', title: '第一章 · 初芽原野', detail: '花圃已复色', open: true },
    ])
    expect(campForestLabel({ stamp: true, cardBack: true })).toBeUndefined()
    expect(shownChapter('forest', { stamp: true, cardBack: true })).toBe('meadow')
    expect(campMeadowLabel({ cardBack: true, stamp: true })).toBe('花圃已复色')
    expect(campMeadowLabel({ cardBack: false, stamp: true })).toBe('小径已复绿')
    expect(campMeadowLabel({ stamp: false })).toBe('查看地图')
    expect(campMeadowLabel(undefined)).toBe('查看地图')
  })

  it('初芽邮戳后可进入，花圃和战斗不是门槛', () => {
    const locked: ForestWorld = { stamp: false, cardBack: true, forestStep: 2, forestStamp: true }
    expect(chapterTabs(locked)[1]?.open).toBe(false)
    expect(chapterTabs(locked)[1]?.detail).toBe('初芽邮戳后可进入')
    expect(shownChapter('forest', locked)).toBe('meadow')
    expect(campForestLabel(locked)).toBe('初芽邮戳后可进入')
    expect(forestGuide(locked)).toContain('初芽')
    expect(forestGuide(locked)).toContain('复绿')

    expect(shownChapter('forest', open)).toBe('forest')
    expect(chapterTabs(open)[1]?.open).toBe(true)
    expect(canopyStage({ ...open, cardBack: true, forestStep: 1 })).toBe(1)
    expect(forestAct({ ...open, cardBack: true, forestStep: 1 }, 'needle')).toEqual({ accepted: true, action: 'forestNeedle' })
  })

  it('三步分别提交阔叶、针叶、裂叶，载荷只有 action', () => {
    expect(LEAVES.map(item => item.action)).toEqual(['forestBroad', 'forestNeedle', 'forestSplit'])
    const steps = [
      { step: 0, shape: 'broad' as const, action: 'forestBroad' as const },
      { step: 1, shape: 'needle' as const, action: 'forestNeedle' as const },
      { step: 2, shape: 'split' as const, action: 'forestSplit' as const },
    ]
    for (const item of steps) {
      const world = { ...open, forestStep: item.step }
      const result = forestAct(world, item.shape)
      expect(result).toEqual({ accepted: true, action: item.action })
      if (result.accepted) expect(forestPayload(result.action)).toEqual({ action: item.action })
    }
    expect(forestPayload('forestBroad')).toEqual({ action: 'forestBroad' })
    expect(Object.keys(forestPayload('forestNeedle'))).toEqual(['action'])
    expect(forestAct({ ...open, forestStep: 2.9 }, 'split')).toEqual({ accepted: true, action: 'forestSplit' })
    expect(forestAct({ ...open, forestStep: -4 }, 'broad')).toEqual({ accepted: true, action: 'forestBroad' })
  })

  it('认错时给出对应的叶形观察建议，且不带可提交动作', () => {
    const wrong = [
      { step: 0, shape: 'needle' as const, hint: '圆影' },
      { step: 0, shape: 'split' as const, hint: '几道' },
      { step: 1, shape: 'broad' as const, hint: '细线' },
      { step: 1, shape: 'split' as const, hint: '针影' },
      { step: 2, shape: 'broad' as const, hint: '叶缝' },
      { step: 2, shape: 'needle' as const, hint: '几指' },
    ]
    const seen = new Set<string>()
    for (const item of wrong) {
      const result = forestAct({ ...open, forestStep: item.step }, item.shape)
      expect(result.accepted).toBe(false)
      if (!result.accepted) {
        expect(result.explain).toContain(item.hint)
        expect(result.explain).toContain('没有消耗日光')
        expect(result.explain).toContain('没有提交')
        expect(result.explain.length).toBeGreaterThan(item.hint.length)
        expect('action' in result).toBe(false)
        seen.add(result.explain)
      }
    }
    expect(seen.size).toBe(wrong.length)
    const done = forestAct({ ...open, forestStamp: true }, 'broad')
    expect(done.accepted).toBe(false)
    if (!done.accepted) {
      expect(done.explain).toContain('复绿')
      expect(done.explain).toContain('邮戳')
      expect('action' in done).toBe(false)
    }
  })

  it('向导按当前一步提示要看的叶形', () => {
    expect(forestGuide(open)).toContain('阔叶')
    expect(forestGuide(open)).toContain('圆')
    expect(forestGuide(open)).toContain('不需要定位')
    expect(forestGuide({ ...open, forestStep: 1 })).toContain('针叶')
    expect(forestGuide({ ...open, forestStep: 1 })).toContain('细线')
    expect(forestGuide({ ...open, forestStep: 2 })).toContain('裂叶')
    expect(forestGuide({ ...open, forestStep: 2 })).toContain('几道')
    expect(forestGuide({ ...open, forestStamp: true })).toContain('永久')
    expect(forestGuide(undefined)).toContain('还没有')
  })

  it('林冠按步骤复绿，重进读回原来的一步', () => {
    const saved: ForestWorld = { stamp: true, forestStep: 1, forestStamp: false }
    expect(forestStep(saved)).toBe(1)
    expect(canopyStage(saved)).toBe(1)
    expect(campForestLabel(saved)).toBe('林冠 1 / 3')
    expect(canopyStage(open)).toBe(0)
    expect(canopyStage({ ...open, forestStep: 2 })).toBe(2)
    expect(canopyStage({ stamp: true, forestStep: 0, forestStamp: true })).toBe(3)
    expect(canopyStage({ forestStep: 2, forestStamp: false })).toBe(0)
    expect(campForestLabel({ ...open, forestStamp: true })).toBe('翡翠邮戳 · 林冠已复绿')
    expect(shownChapter('forest', undefined)).toBe('meadow')
  })

  it('晴天、雨景、夜间给出不同的模拟线索', () => {
    const sunny = forestSceneCopy(open, '晴天')
    const rain = forestSceneCopy(open, '雨景')
    const night = forestSceneCopy(open, '夜间')
    expect(new Set([sunny.clue, rain.clue, night.clue]).size).toBe(3)
    expect(sunny.mark).toBe('模拟 · 晴天')
    expect(rain.mark).toBe('模拟 · 雨景')
    expect(night.mark).toBe('模拟 · 夜间')
    expect(sunny.clue).toContain('叶隙光')
    expect(sunny.clue).toContain('宽圆的叶影')
    expect(sunny.clue).toContain('走近')
    expect(sunny.clue).toContain('模拟')
    expect(sunny.clue).toContain('不读取定位')
    expect(rain.clue).toContain('雨滴')
    expect(night.clue).toContain('月光')
    expect(forestSceneCopy({ ...open, forestStep: 1 }, '晴天').clue).toContain('针影')
    expect(forestSceneCopy({ ...open, forestStep: 2 }, '雨景').clue).toContain('裂成几道')
    expect(forestSceneCopy(open, '随时段').mark).toBe('模拟 · 晴天')

    const done: ForestWorld = { stamp: true, forestStep: 2, forestStamp: true }
    const clear = [forestSceneCopy(done, '晴天'), forestSceneCopy(done, '雨景'), forestSceneCopy(done, '夜间')]
    expect(new Set(clear.map(item => item.clue)).size).toBe(3)
    expect(clear.map(item => item.mark)).toEqual(['模拟 · 晴天', '模拟 · 雨景', '模拟 · 夜间'])
    expect(clear.every(item => item.clue.includes('复绿'))).toBe(true)

    const closed = { ...open, stamp: false }
    const gate = [forestSceneCopy(closed, '晴天'), forestSceneCopy(closed, '雨景'), forestSceneCopy(closed, '夜间')]
    expect(new Set(gate.map(item => item.clue)).size).toBe(3)
    expect(gate.map(item => item.mark)).toEqual(['模拟 · 晴天', '模拟 · 雨景', '模拟 · 夜间'])
    expect(gate.every(item => item.clue.includes('林缘'))).toBe(true)
    expect(forestSceneCopy(closed, '雨景').clue).toContain('雨')
    expect(forestSceneCopy(closed, '夜间').clue).toContain('夜间')
  })

  it('通关后给出永久邮戳、散步线索和鸟鸣地址', () => {
    const reward = forestReward({ stamp: true, cardBack: false, forestStep: 2, forestStamp: true })
    expect(reward?.stamp).toContain('翡翠邮戳')
    expect(reward?.stamp).toContain('永久')
    expect(reward?.walk).toContain('散步')
    expect(reward?.walk).toContain('走近')
    expect(reward?.walk).toContain('阔叶')
    expect(reward?.walk).toContain('针叶')
    expect(reward?.walk).toContain('裂叶')
    expect(reward?.birds).toBe(FOREST_BIRDS)
    expect(FOREST_BIRDS).toBe('/static/forest-birds.wav')
    expect(forestReward(open)).toBeUndefined()
    expect(forestReward({ stamp: false, forestStep: 3, forestStamp: true })).toBeUndefined()
  })
})
