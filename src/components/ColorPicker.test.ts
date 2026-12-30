import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/svelte'
import { get } from 'svelte/store'
import { tick } from 'svelte'
import ColorPicker from './ColorPicker.svelte'
import { picker_value } from '../store/colorpicker'

// jsdom has no dialog methods
beforeAll(() => {
  HTMLDialogElement.prototype.show ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
})

const SPACES = [
  'srgb', 'srgb-linear', 'hsl', 'hwb', 'display-p3', 'a98-rgb', 'lab', 'lch',
  'oklch', 'oklab', 'rec2020', 'prophoto', 'xyz', 'xyz-d50', 'xyz-d65',
]

let picker: any
const numbers = () => [...picker.querySelectorAll('input[type=number]')] as HTMLInputElement[]

async function open(color: string) {
  picker.setColor(color)
  await tick()
}

async function changeSpace(space: string) {
  const select = picker.querySelector('.colorspace') as HTMLSelectElement
  select.value = space
  await fireEvent.change(select)
  await tick()
}

beforeEach(() => {
  render(ColorPicker)
  picker = document.querySelector('#color-picker')
})
afterEach(() => cleanup())

describe('color picker only writes valid colors', () => {
  for (const color of ['black', 'white', '#888888', 'oklch(70% 0.1 none)', 'lch(60% none none)', 'rgb(none 50% 50% / none)']) {
    it(`${color} converts to every color space`, async () => {
      for (const space of SPACES) {
        await open(color)
        await changeSpace(space)
        expect(get(picker_value), space).not.toMatch(/NaN|null|undefined/)
      }
    })
  }

  it('grays get hue 0', async () => {
    await open('white')
    await changeSpace('hsl')
    expect(get(picker_value)).toBe('hsl(0 0% 100%)')
    await open('#888888')
    await changeSpace('hwb')
    expect(get(picker_value)).toBe('hwb(0 53% 47%)')
    await open('black')
    await changeSpace('lch')
    expect(get(picker_value)).toBe('lch(0% 0 0)')
  })

  it('a gray written with none stays gray', async () => {
    await open('lch(60% none none)')
    await changeSpace('oklch')
    expect(get(picker_value)).toMatch(/^oklch\(\d+% 0\.00 \d+\)$/)
  })
})

describe('number fields', () => {
  it('clearing one keeps the color until a new number is typed', async () => {
    await open('oklch(70% 0.2 200)')
    const [lightness] = numbers()
    lightness.focus()
    await fireEvent.input(lightness, { target: { value: '' } })
    expect(get(picker_value)).toBe('oklch(70% 0.20 200)')
    await fireEvent.input(lightness, { target: { value: '4' } })
    await fireEvent.input(lightness, { target: { value: '45' } })
    expect(get(picker_value)).toBe('oklch(45% 0.20 200)')
  })

  it('leaving one empty puts the last number back', async () => {
    await open('oklch(70% 0.2 200)')
    const [lightness, chroma] = numbers()
    lightness.focus()
    await fireEvent.input(lightness, { target: { value: '45' } })
    await fireEvent.input(lightness, { target: { value: '' } })
    chroma.focus()
    expect(lightness.value).toBe('45')
    expect(get(picker_value)).toBe('oklch(45% 0.20 200)')
  })
})
