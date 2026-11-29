import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { ToolHeader } from './ToolHeader'

afterEach(cleanup)

describe('ToolHeader', () => {
  it('puts the free line, the h1 and the intro in that order', () => {
    render(<ToolHeader title="True Count Calculator" intro="Enter the running count." />)
    const header = screen.getByTestId('tool-header')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('True Count Calculator')
    expect(header.textContent).toMatch(/^Free · no account · nothing is saved.*True Count Calculator.*Enter the running count\.$/)
  })
})
