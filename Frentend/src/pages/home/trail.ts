export interface TrailCue {
  next: string
  reward: string
}

export function trailCue(input: {
  plants: number
  observed?: boolean
  stamp?: boolean
  forestOffered?: boolean
  forestStamp?: boolean
  cardBack?: boolean
}): TrailCue | null {
  if (input.plants <= 0) {
    return {
      next: '收录一株后，幼苗就能带你去初芽原野。',
      reward: '奖励是小径复绿和初芽邮戳。'
    }
  }
  if (input.observed !== true) {
    return {
      next: '下一步：去初芽原野，跟向导观察叶片。',
      reward: '然后转动叶片，让光落到路标上。'
    }
  }
  if (input.stamp !== true) {
    return {
      next: '下一步：转动叶片，让光落到路标上。',
      reward: '奖励是初芽邮戳，小径会保持复绿。'
    }
  }
  if (input.forestOffered === true && input.forestStamp !== true) {
    return {
      next: '下一步：进入翡翠森林，补回三处叶影。',
      reward: '奖励是翡翠邮戳。花圃净化是可选战斗。'
    }
  }
  if (input.cardBack !== true) {
    return {
      next: '可选：等伙伴成熟后，去雾中花圃做一次净化。',
      reward: '奖励是纪念卡背，不做也不影响邮戳。'
    }
  }
  return null
}
