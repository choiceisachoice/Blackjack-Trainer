import { describe, it, expect, beforeEach } from 'vitest'
import { CASINO_SETUP_KEY, loadCasinoSetup, saveCasinoSetup } from './casino-setup'
import { DEFAULT_CONFIG } from '../components/casino-session/helpers'
import { CountingSystemId } from '../engine/counting/types'

describe('casino setup memory', () => {
  beforeEach(() => localStorage.clear())

  it('opens on the defaults when nothing was kept', () => {
    expect(loadCasinoSetup(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG)
  })

  it('brings back the review switch, the play style and the count check as they were left', () => {
    saveCasinoSetup({ ...DEFAULT_CONFIG, trainingMode: false, playStyle: 'basic', countCheckFrequency: 'never', showDeviationHints: false })
    const back = loadCasinoSetup(DEFAULT_CONFIG)
    expect(back.trainingMode).toBe(false)
    expect(back.playStyle).toBe('basic')
    expect(back.countCheckFrequency).toBe('never')
    expect(back.showDeviationHints).toBe(false)
  })

  it('keeps the app’s counting system, not the one stored with the table', () => {
    saveCasinoSetup({ ...DEFAULT_CONFIG, countingSystem: CountingSystemId.KO })
    expect(loadCasinoSetup({ ...DEFAULT_CONFIG, countingSystem: CountingSystemId.HiLo }).countingSystem).toBe(CountingSystemId.HiLo)
  })

  it('never remembers the trial table', () => {
    saveCasinoSetup({ ...DEFAULT_CONFIG, trial: true, trainingMode: false })
    expect(localStorage.getItem(CASINO_SETUP_KEY)).toBeNull()
  })

  it('falls back to the defaults on anything unreadable', () => {
    localStorage.setItem(CASINO_SETUP_KEY, '{not json')
    expect(loadCasinoSetup(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG)
    localStorage.setItem(CASINO_SETUP_KEY, JSON.stringify({ ...DEFAULT_CONFIG, minBet: -5 }))
    expect(loadCasinoSetup(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG)
  })
})
