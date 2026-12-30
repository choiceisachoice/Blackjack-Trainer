import { describe, expect, it } from 'vitest'
import { ALL_ACHIEVEMENTS } from '../../services/achievements/achievement-list'
import { awardCount } from './award-count'

const byId = (id: string) => ALL_ACHIEVEMENTS.find(a => a.id === id)!
const byType = (type: string) => ALL_ACHIEVEMENTS.find(a => a.requirement.type === type && a.requirement.value > 1)!

describe('awardCount', () => {
  it('gives back the count behind the percentage, for every count up to the target', () => {
    const a = byType('sessions')
    for (let n = 0; n < a.requirement.value; n++) {
      expect(awardCount(a, (n / a.requirement.value) * 100)).toEqual({ done: n, total: a.requirement.value })
    }
  })

  it('never calls a locked award complete', () => {
    const a = byId('week_warrior')
    expect(awardCount(a, 100)).toEqual({ done: 6, total: 7 })
  })

  it('says nothing where there is no count: hours, accuracy, a single step', () => {
    expect(awardCount(byType('time'), 40)).toBeNull()
    expect(awardCount(byType('accuracy'), 40)).toBeNull()
    expect(awardCount(byId('first_hand'), 0)).toBeNull()
    expect(awardCount(byType('sessions'), Number.NaN)).toBeNull()
  })
})
