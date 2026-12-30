import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { localeReady } from '../../i18n'
import { ALL_ACHIEVEMENTS } from '../../services/achievements/achievement-list'
import { AwardDetail } from './AwardDetail'

beforeAll(() => localeReady)
afterEach(cleanup)

const award = (id: string) => ALL_ACHIEVEMENTS.find(a => a.id === id)!
const base = { color: '#fff', onClose: () => {} }

describe('AwardDetail', () => {
  it('says how many are done and how many are left', () => {
    render(<AwardDetail {...base} achievement={award('week_warrior')} unlocked={false} progress={(3 / 7) * 100} />)
    expect(screen.getByTestId('award-detail-progress')).toHaveTextContent('3 of 7')
    expect(screen.getByTestId('award-detail-left')).toHaveTextContent('4 to go')
    expect(screen.getByTestId('award-detail-status')).toHaveTextContent('Locked')
  })

  it('gives a percentage, not an invented count, where nothing is counted one by one', () => {
    const hours = ALL_ACHIEVEMENTS.find(a => a.requirement.type === 'time')!
    render(<AwardDetail {...base} achievement={hours} unlocked={false} progress={40} />)
    expect(screen.getByTestId('award-detail-progress')).toHaveTextContent('40 %')
    expect(screen.queryByTestId('award-detail-left')).toBeNull()
  })

  it('shows the day it was won and no bar once it is unlocked, and closes', () => {
    const onClose = vi.fn()
    render(<AwardDetail {...base} achievement={award('week_warrior')} unlocked date="29 Nov 2026" progress={100} onClose={onClose} />)
    expect(screen.getByTestId('award-detail-date')).toHaveTextContent('Unlocked on 29 Nov 2026')
    expect(screen.queryByTestId('award-detail-progress')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
