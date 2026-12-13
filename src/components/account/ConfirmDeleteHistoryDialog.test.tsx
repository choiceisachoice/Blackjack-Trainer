import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ConfirmDeleteHistoryDialog } from './ConfirmDeleteHistoryDialog'

afterEach(cleanup)

describe('ConfirmDeleteHistoryDialog', () => {
  it('is an alert dialog with a title and a body that say what goes and what stays', () => {
    render(<ConfirmDeleteHistoryDialog onKeep={() => {}} onDelete={() => {}} />)
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName('Delete your training history?')
    expect(dialog).toHaveAccessibleDescription(/level, XP and achievements stay/i)
    expect(dialog.textContent).not.toMatch(/all training data/i)
  })

  it('puts the focus on keeping, not on deleting', () => {
    render(<ConfirmDeleteHistoryDialog onKeep={() => {}} onDelete={() => {}} />)
    expect(document.activeElement).toBe(screen.getByTestId('delete-history-keep'))
  })

  it('treats Escape and a click beside the dialog as "keep"', () => {
    const onKeep = vi.fn()
    const onDelete = vi.fn()
    render(<ConfirmDeleteHistoryDialog onKeep={onKeep} onDelete={onDelete} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByTestId('delete-history-backdrop'))
    expect(onKeep).toHaveBeenCalledTimes(2)
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('deletes only on its red button', () => {
    const onDelete = vi.fn()
    render(<ConfirmDeleteHistoryDialog onKeep={() => {}} onDelete={onDelete} />)
    fireEvent.click(screen.getByTestId('delete-history-confirm'))
    expect(onDelete).toHaveBeenCalledOnce()
  })

  it('locks both answers while the deletion runs', () => {
    const onKeep = vi.fn()
    render(<ConfirmDeleteHistoryDialog busy onKeep={onKeep} onDelete={() => {}} />)
    expect(screen.getByTestId('delete-history-keep')).toBeDisabled()
    expect(screen.getByTestId('delete-history-confirm')).toBeDisabled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onKeep).not.toHaveBeenCalled()
  })
})
