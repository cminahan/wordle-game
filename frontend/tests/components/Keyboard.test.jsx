import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Keyboard from '../../src/components/Keyboard'
import { STRINGS } from '../../src/constants/strings'

describe('Keyboard', () => {
  it('has all 26 letters plus Enter and Backspace', () => {
    render(<Keyboard statuses={{}} onKey={() => {}} disabled={false} />)
    expect(screen.getAllByRole('button')).toHaveLength(28)
  })

  it('reports which key was clicked', async () => {
    const onKey = vi.fn()
    render(<Keyboard statuses={{}} onKey={onKey} disabled={false} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'q' }))
    await user.click(screen.getByRole('button', { name: STRINGS.keyboard.enter }))
    await user.click(screen.getByRole('button', { name: STRINGS.keyboard.backspaceLabel }))

    expect(onKey.mock.calls).toEqual([['q'], ['enter'], ['backspace']])
  })

  it('colors keys by their status', () => {
    render(<Keyboard statuses={{ a: 'correct', b: 'present', c: 'absent' }} onKey={() => {}} disabled={false} />)
    expect(screen.getByRole('button', { name: `a ${STRINGS.status.correct}` })).toHaveClass('correct')
    expect(screen.getByRole('button', { name: `b ${STRINGS.status.present}` })).toHaveClass('present')
    expect(screen.getByRole('button', { name: `c ${STRINGS.status.absent}` })).toHaveClass('absent')
    expect(screen.getByRole('button', { name: 'd' })).not.toHaveClass('correct', 'present', 'absent')
  })

  it('ignores clicks when disabled', async () => {
    const onKey = vi.fn()
    render(<Keyboard statuses={{}} onKey={onKey} disabled />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'q' }))
    expect(onKey).not.toHaveBeenCalled()
  })
})
