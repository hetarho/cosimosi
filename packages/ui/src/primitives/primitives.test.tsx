import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { encodeLinear, linearRgbToHex } from '@cosimosi/color'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Alert } from './alert.tsx'
import { Badge } from './badge.tsx'
import { Button } from './button.tsx'
import { dustKindOf } from './button-styles.ts'
import { Checkbox } from './checkbox.tsx'
import { Dialog } from './dialog.tsx'
import { Disclosure } from './disclosure.tsx'
import { IconButton } from './icon-button.tsx'
import { BackIcon, ICON_SIZE_LG } from './icons.tsx'
import { Menu } from './menu.tsx'
import { ObscuredText } from './obscured-text.tsx'
import { SegmentedControl } from './segmented-control.tsx'
import { Sheet } from './sheet.tsx'
import { Skeleton } from './skeleton.tsx'
import { Switch } from './switch.tsx'
import { Tabs } from './tabs.tsx'
import { Select } from './select.tsx'
import { TextField } from './text-field.tsx'
import { Toast } from './toast.tsx'
import { Tooltip } from './tooltip.tsx'
import { VisuallyHidden } from './visually-hidden.tsx'
import { SHEET_GESTURE } from '../lib/sheet-geometry.ts'
import { dustRegistry } from '../material/dust-registry.ts'
import { useCoveredChrome } from '../material/use-dust-surface.ts'
import { contrastRatio, parseHex, relativeLuminance, WCAG_AA_TEXT } from '../a11y/contrast.ts'
import { oklchToLinearRgb, parseOklch } from '../lib/oklch.ts'
import { themes } from '../palette.ts'
// The demo sky's emotion set; `@cosimosi/ui` takes no runtime dependency on the emotion package.
import { MAX_SHOWCASE_EMOTIONS, showcaseEmotions } from '../../../emotion/src/slices.ts'

afterEach(cleanup)
afterEach(() => vi.unstubAllGlobals())

describe('Disclosure', () => {
  it('keeps edits when hidden and reopened', async () => {
    const user = userEvent.setup()
    render(
      <Disclosure label="Edit memory">
        <TextField label="Name" defaultValue="Morning" />
      </Disclosure>,
    )
    const trigger = screen.getByText('Edit memory')
    const input = screen.getByLabelText('Name')
    expect(input).not.toBeVisible()
    await user.click(trigger)
    await user.clear(input)
    await user.type(input, 'Quiet morning')
    await user.click(trigger)
    expect(input).not.toBeVisible()
    await user.click(trigger)
    expect(input).toBeVisible()
    expect(input).toHaveValue('Quiet morning')
  })
})

describe('Button', () => {
  it('renders its label and is keyboard-clickable', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })

    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('disables interaction and marks busy while loading', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    )
    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('honors the disabled state', () => {
    render(<Button disabled>Save</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('stays disabled while loading even when disabled is explicitly false', () => {
    render(
      <Button disabled={false} loading>
        Save
      </Button>,
    )
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('adjusts emphasis, role, brightness and modal priority without restarting the gather', async () => {
    const before = dustRegistry.surfaces().length
    const view = render(
      <Button style={{ width: 100 }} color="primary" dust={{ brightness: 0.84 }}>
        Launch
      </Button>,
    )
    await act(async () => {})
    const button = screen.getByRole('button')
    const record = dustRegistry.surfaces()[before]!
    expect(record).toMatchObject({
      emphasis: 'normal',
      brightness: 0.84,
      tone: 'primary',
      primary: true,
      aboveScrim: false,
    })
    expect(button.style.width).toBe('100px')
    expect(button.style.getPropertyValue('--dust-brightness')).toBe('0.84')
    view.rerender(
      <Button
        variant="outlined"
        aboveScrim
        color="neutral"
        dust={{ emphasis: 'accent', color: 'tertiary', brightness: 7 }}
      >
        Launch
      </Button>,
    )
    await act(async () => {})
    expect(dustRegistry.surfaces()[before]).toBe(record)
    expect(record).toMatchObject({
      kind: 'button-outlined',
      emphasis: 'accent',
      brightness: 2,
      tone: 'tertiary',
      primary: false,
      aboveScrim: true,
    })
    expect(button).toHaveClass('btn-c-neutral')
    expect(button).toHaveAttribute('data-dust-emphasis', 'accent')
    expect(button.style.getPropertyValue('--dust-hue')).toBe('var(--color-tertiary)')
    expect(button).not.toHaveAttribute('dust')
    expect(button).not.toHaveAttribute('aboveScrim')
    view.rerender(<Button dust={{ brightness: Number.NaN }}>Launch</Button>)
    expect(record).toMatchObject({ brightness: 1, emphasis: 'normal', aboveScrim: false })
    view.rerender(<Button dust={{ brightness: -1 }}>Launch</Button>)
    expect(record.brightness).toBe(0)
  })

  it('wears its dust by appearance and says its role in the tone: a band, a ring, or a cloud', async () => {
    const before = dustRegistry.surfaces().length
    render(
      <>
        <Button variant="contained" color="primary">
          Launch
        </Button>
        <Button variant="contained" color="danger">
          Delete
        </Button>
        <Button variant="outlined" color="secondary">
          Later
        </Button>
        <Button variant="text" color="neutral">
          Cancel
        </Button>
        <IconButton variant="outlined" color="neutral" label="Back" icon={<BackIcon />} />
        <IconButton variant="text" color="neutral" label="More" icon={<BackIcon />} />
      </>,
    )
    await act(async () => {})
    // Text is a bare label whose dust only answers the hand: it holds no points at rest, so a
    // toolbar of text buttons costs nothing until one is hovered or focused.
    expect(
      dustRegistry
        .surfaces()
        .slice(before)
        .map(({ kind, tone, primary }) => ({ kind, tone, primary })),
    ).toEqual([
      { kind: 'button-contained', tone: 'primary', primary: true },
      { kind: 'button-contained', tone: 'danger', primary: false },
      { kind: 'button-outlined', tone: 'secondary', primary: false },
      { kind: 'button-text', tone: 'neutral', primary: false },
      { kind: 'button-outlined', tone: 'neutral', primary: false },
      { kind: 'button-text', tone: 'neutral', primary: false },
    ])
  })
})

describe('a text control answers the hand in dust (UI-44, UI-65)', () => {
  it('maps every appearance to its dust kind, text included', () => {
    expect(dustKindOf('contained')).toBe('button-contained')
    expect(dustKindOf('outlined')).toBe('button-outlined')
    expect(dustKindOf('text')).toBe('button-text')
  })

  it('measures the lit text separately from its full-width hit area and retains it for departure', async () => {
    const before = dustRegistry.surfaces().length
    render(<Button variant="text">Create account</Button>)
    await act(async () => {})
    const button = screen.getByRole('button')
    const label = screen.getByText('Create account')
    button.getBoundingClientRect = () => new DOMRect(0, 0, 336, 40)
    const measure = vi
      .spyOn(label, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(128, 8, 80, 24))
    // jsdom has no input modality: a text control lights on keyboard focus alone (UI-44), so the
    // key press is the test's to give, while the button holds DOM focus.
    const answer = button.matches.bind(button)
    vi.spyOn(button, 'matches').mockImplementation(
      (query: string) =>
        (query === ':focus-visible' && document.activeElement === button) || answer(query),
    )
    const record = dustRegistry.surfaces()[before]!
    record.measure()
    expect(measure).not.toHaveBeenCalled()
    button.focus()
    expect(record.measure()).toMatchObject({ rect: { width: 336 }, labelWidth: 80 })
    button.blur()
    expect(record.measure()?.labelWidth).toBe(80)
    expect(measure).toHaveBeenCalledTimes(1)
  })

  it('registers a text Button and a text IconButton as button-text and never holds back the label', async () => {
    const before = dustRegistry.surfaces().length
    // A host announced but not yet drawing: a surface nobody has seen waits in the canvas form.
    const withdraw = dustRegistry.announceHost()
    render(
      <>
        <Button variant="text" color="secondary">
          About
        </Button>
        <IconButton variant="text" color="neutral" label="More" icon={<BackIcon />} />
      </>,
    )
    await act(async () => {})
    const records = dustRegistry.surfaces().slice(before)
    expect(records.map(({ kind, tone }) => ({ kind, tone }))).toEqual([
      { kind: 'button-text', tone: 'secondary' },
      { kind: 'button-text', tone: 'neutral' },
    ])
    const controls = [
      screen.getByRole('button', { name: 'About' }),
      screen.getByRole('button', { name: 'More' }),
    ]
    // The label is whole in the form it wears: the CSS form leaves opacity alone, and the canvas
    // form reads the content the registry wrote, which is whole for a text control.
    const labelShown = (form: 'css' | 'canvas') => {
      for (const control of controls) {
        expect(control).toHaveAttribute('data-dust', form)
        expect(control.style.getPropertyValue('--dust-content')).toBe('1')
        const opacity = cascaded(control, 'opacity')
        if (form === 'css') expect(opacity).toBeUndefined()
        else expect(opacity).toBe('var(--dust-content, 1)')
      }
      expect(screen.getByText('About')).toBeVisible()
    }
    // The label does not wait with it.
    try {
      labelShown('canvas')
    } finally {
      await act(async () => withdraw())
    }
    // No host at all.
    labelShown('css')

    // A running host that claims them.
    const host = dustRegistry.attachHost()
    try {
      await act(async () => {
        for (const record of records) host.claim(record.id, true)
      })
      labelShown('canvas')
      for (const control of controls) expect(control).toHaveAttribute('data-dust-phase', 'settled')
    } finally {
      await act(async () => host.release())
    }
    labelShown('css')
  })
})

describe('Badge dust', () => {
  it('registers only opted-in chips, retaining their theme role', async () => {
    const before = dustRegistry.surfaces().length
    render(
      <>
        <Badge>One</Badge>
        <Badge variant="neutral">Two</Badge>
        <Badge variant="success" dust={{ brightness: 0.85 }}>
          Ready
        </Badge>
      </>,
    )
    await act(async () => {})
    expect(dustRegistry.surfaces().slice(before)).toMatchObject([
      { tone: 'success', brightness: 0.85, emphasis: 'normal' },
    ])
    expect(screen.getByText('One')).not.toHaveAttribute('data-dust')
  })
})

describe('IconButton', () => {
  it('names the control and keeps its icon decorative', () => {
    render(<IconButton label="Back" icon={<BackIcon size={ICON_SIZE_LG} />} />)
    const button = screen.getByRole('button', { name: 'Back' })
    const icon = button.querySelector('svg')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon).toHaveAttribute('width', String(ICON_SIZE_LG))
  })
})

describe('TextField', () => {
  it('associates label, description and error', () => {
    render(<TextField label="Email" description="Work address" error="Required" />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    const describedBy = input.getAttribute('aria-describedby') ?? ''
    expect(describedBy.split(' ')).toHaveLength(2)
    expect(screen.getByText('Required')).toBeInTheDocument()
  })
})

describe('Select', () => {
  const items = [
    { value: 'calm', label: 'Calm' },
    { value: 'joy', label: 'Joy' },
  ] as const

  it('associates label, description and error like the other fields', () => {
    render(
      <Select
        items={items}
        value="calm"
        onValueChange={() => {}}
        label="Mood"
        description="How it felt"
        error="Pick one"
      />,
    )
    const select = screen.getByLabelText('Mood')
    expect(select).toHaveAttribute('aria-invalid', 'true')
    // ONE aria-describedby carrying both, in reading order — two attributes would let a reader hear the
    // description and miss why the field is invalid.
    const describedBy = select.getAttribute('aria-describedby') ?? ''
    expect(describedBy.split(' ')).toHaveLength(2)
    expect(screen.getByText('Pick one')).toBeInTheDocument()
  })

  it('is a real select, so the keyboard works without being re-implemented', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<Select items={items} value="calm" onValueChange={onValueChange} label="Mood" />)
    const select = screen.getByRole('combobox', { name: 'Mood' })

    expect(select.tagName).toBe('SELECT')
    expect(screen.getAllByRole('option')).toHaveLength(items.length)
    await user.selectOptions(select, 'joy')
    expect(onValueChange).toHaveBeenCalledWith('joy')
  })

  it('is named by ariaLabel when it carries no visible label', () => {
    render(<Select items={items} value="calm" onValueChange={() => {}} ariaLabel="Mood" />)
    expect(screen.getByRole('combobox', { name: 'Mood' })).toBeInTheDocument()
  })

  it('blocks interaction when disabled', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <Select items={items} value="calm" onValueChange={onValueChange} label="Mood" disabled />,
    )
    const select = screen.getByRole('combobox', { name: 'Mood' })

    expect(select).toBeDisabled()
    await user.click(select)
    expect(onValueChange).not.toHaveBeenCalled()
  })
})

describe('Switch', () => {
  it('toggles aria-checked from the keyboard', async () => {
    const user = userEvent.setup()
    function Controlled() {
      const [on, setOn] = useState(false)
      return <Switch checked={on} onCheckedChange={setOn} label="Wifi" />
    }
    render(<Controlled />)
    const toggle = screen.getByRole('switch', { name: 'Wifi' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })
})

describe('Tabs', () => {
  it('moves selection and roving focus with arrow keys', async () => {
    const user = userEvent.setup()
    function Controlled() {
      const [value, setValue] = useState('profile')
      return (
        <Tabs
          ariaLabel="Account"
          value={value}
          onValueChange={setValue}
          items={[
            { value: 'profile', label: 'Profile', panelId: 'profile-panel' },
            { value: 'diary', label: 'Diary', panelId: 'diary-panel' },
          ]}
        />
      )
    }
    render(<Controlled />)

    const profile = screen.getByRole('tab', { name: 'Profile' })
    const diary = screen.getByRole('tab', { name: 'Diary' })
    expect(profile).toHaveAttribute('aria-selected', 'true')
    profile.focus()
    await user.keyboard('{ArrowRight}')
    expect(diary).toHaveFocus()
    expect(diary).toHaveAttribute('aria-selected', 'true')
    expect(diary).toHaveAttribute('aria-controls', 'diary-panel')
  })
})

describe('SegmentedControl', () => {
  it('slides one dust surface with the selected radio and retires it on an unknown value', async () => {
    const before = dustRegistry.surfaces().length
    const props = {
      ariaLabel: 'Sort',
      items: [
        { value: 'newest', label: 'Newest' },
        { value: 'oldest', label: 'Oldest' },
      ],
      onValueChange: () => {},
    }
    const view = render(
      <SegmentedControl {...props} value="newest" dust={{ color: 'secondary' }} />,
    )
    await act(async () => {})
    const thumb = dustRegistry.surfaces()[before]
    expect(thumb).toMatchObject({ tone: 'secondary', emphasis: 'normal' })
    view.rerender(<SegmentedControl {...props} value="oldest" />)
    await act(async () => {})
    expect(dustRegistry.surfaces()[before]).toBe(thumb)
    view.rerender(<SegmentedControl {...props} value="unknown" />)
    await act(async () => {})
    expect(dustRegistry.surfaces()).toHaveLength(before)
  })

  it.each([false, true])(
    'clears the ground only while the selected thumb is on canvas (toggle %s)',
    async (toggle) => {
      const host = dustRegistry.attachHost()
      const before = dustRegistry.surfaces().length
      const view = render(
        <SegmentedControl
          toggle={toggle}
          ariaLabel="Sort"
          value="newest"
          onValueChange={() => {}}
          items={[
            { value: 'newest', label: 'Newest' },
            { value: 'oldest', label: 'Oldest' },
          ]}
        />,
      )
      const track = screen.getByRole(toggle ? 'switch' : 'radiogroup')
      try {
        await act(async () => {})
        const record = dustRegistry.surfaces()[before]!
        await act(async () => host.claim(record.id, true))
        expect(track).toHaveAttribute('data-dust-track', 'canvas')
        expect(track).not.toHaveClass('bg-surface')
        expect(track.querySelector('.segment-thumb')).toHaveAttribute('data-dust', 'canvas')
      } finally {
        await act(async () => host.release())
      }
      expect(track).toHaveAttribute('data-dust-track', 'css')
      view.unmount()
    },
  )

  it('exposes a radiogroup and moves selection with arrow keys', async () => {
    const user = userEvent.setup()
    function Controlled() {
      const [value, setValue] = useState('newest')
      return (
        <SegmentedControl
          ariaLabel="Sort"
          value={value}
          onValueChange={setValue}
          items={[
            { value: 'newest', label: 'Newest' },
            { value: 'oldest', label: 'Oldest' },
          ]}
        />
      )
    }
    render(<Controlled />)

    expect(screen.getByRole('radiogroup', { name: 'Sort' })).toBeInTheDocument()
    const newest = screen.getByRole('radio', { name: 'Newest' })
    const oldest = screen.getByRole('radio', { name: 'Oldest' })
    expect(newest).toHaveAttribute('aria-checked', 'true')
    expect(oldest).toHaveAttribute('tabindex', '-1')

    newest.focus()
    await user.keyboard('{ArrowRight}')
    expect(oldest).toHaveFocus()
    expect(oldest).toHaveAttribute('aria-checked', 'true')
    // It selects a value rather than swapping a panel, so no segment controls one.
    expect(oldest).not.toHaveAttribute('aria-controls')
  })

  it('wraps around at the ends', async () => {
    const user = userEvent.setup()
    function Controlled() {
      const [value, setValue] = useState('newest')
      return (
        <SegmentedControl
          ariaLabel="Sort"
          value={value}
          onValueChange={setValue}
          items={[
            { value: 'newest', label: 'Newest' },
            { value: 'oldest', label: 'Oldest' },
          ]}
        />
      )
    }
    render(<Controlled />)

    screen.getByRole('radio', { name: 'Newest' }).focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'Oldest' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('Checkbox', () => {
  it('reports checked changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Checkbox label="Agree" onCheckedChange={onChange} />)
    await user.click(screen.getByLabelText('Agree'))
    expect(onChange).toHaveBeenCalledWith(true)
  })
})

/**
 * The cascade of `base.css` over one element, enough to read what a material class paints: the
 * plain rules of `@layer components` (none under `@media`, `@supports` or `@keyframes`), matched
 * by the DOM itself and ranked by importance, specificity and order, with `border` and `outline`
 * read for their colour.
 */
const baseCss = readFileSync(join(process.cwd(), 'src', 'base.css'), 'utf8')

interface CssRule {
  readonly selectors: readonly string[]
  readonly declarations: ReadonlyMap<string, { value: string; important: boolean }>
  readonly order: number
}

/** Split on the commas that are not inside parentheses. */
function topLevel(list: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < list.length; i++) {
    const ch = list[i]
    if (ch === '(') depth++
    else if (ch === ')') depth--
    else if (ch === separator && depth === 0) {
      parts.push(list.slice(start, i))
      start = i + 1
    }
  }
  parts.push(list.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}

const componentRules: readonly CssRule[] = (() => {
  const text = baseCss.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: CssRule[] = []
  const stack: { prelude: string; start: number }[] = []
  let mark = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      const prelude = text.slice(mark, i).split(';').at(-1)!.trim()
      stack.push({ prelude, start: i + 1 })
      mark = i + 1
    } else if (text[i] === '}') {
      const block = stack.pop()!
      const body = text.slice(block.start, i)
      const context = stack.map((open) => open.prelude)
      if (
        !block.prelude.startsWith('@') &&
        !body.includes('{') &&
        context.length === 1 &&
        context[0] === '@layer components'
      ) {
        const declarations = new Map<string, { value: string; important: boolean }>()
        for (const declaration of topLevel(body, ';')) {
          const colon = declaration.indexOf(':')
          const raw = declaration.slice(colon + 1).trim()
          declarations.set(declaration.slice(0, colon).trim(), {
            value: raw.replace(/\s*!important$/, ''),
            important: raw.endsWith('!important'),
          })
        }
        rules.push({ selectors: topLevel(block.prelude, ','), declarations, order: rules.length })
      }
      mark = i + 1
    }
  }
  return rules
})()

type Specificity = [number, number, number]
const higher = (a: Specificity, b: Specificity) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

function specificity(selector: string): Specificity {
  const total: Specificity = [0, 0, 0]
  // `:is()`, `:not()` and `:has()` count as their most specific argument; `:where()` as nothing.
  const rest = selector.replace(
    /:(is|not|has|where)\(((?:[^()]|\([^()]*\))*)\)/g,
    (_, name: string, args: string) => {
      if (name !== 'where') {
        const most = topLevel(args, ',')
          .map((arg) => specificity(arg.replace(/^[>+~]\s*/, '')))
          .sort(higher)
          .at(-1)!
        most.forEach((count, index) => (total[index] += count))
      }
      return ''
    },
  )
  total[0] += (rest.match(/#[\w-]+/g) ?? []).length
  total[1] += (rest.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) ?? []).length
  total[2] += (rest.match(/(?:^|[\s>+~])[a-z][\w-]*|::[\w-]+/gi) ?? []).length
  return total
}

const matches = (element: Element, selector: string) => {
  try {
    return element.matches(selector)
  } catch {
    return false
  }
}

/** The colour inside a `border` or `outline` shorthand. */
const strokeColour = (value: string) =>
  value
    .replace(/^\s*[\d.]+(px|rem|em)?\s+/, '')
    .replace(/^(none|solid|dotted|dashed|double)\s*/, '')
    .trim() || 'currentcolor'

/** What the cascade leaves on `property` for this element, or `undefined` when nothing sets it. */
function cascaded(element: Element, property: string): string | undefined {
  const shorthand =
    property === 'border-color' ? 'border' : property === 'outline-color' ? 'outline' : null
  let best: { rank: [number, Specificity, number]; value: string } | null = null
  for (const rule of componentRules) {
    const hits = rule.selectors.filter((selector) => matches(element, selector))
    if (hits.length === 0) continue
    const weight = hits.map(specificity).sort(higher).at(-1)!
    for (const name of [property, shorthand]) {
      const declaration = name ? rule.declarations.get(name) : undefined
      if (!declaration) continue
      const rank: [number, Specificity, number] = [
        declaration.important ? 1 : 0,
        weight,
        rule.order,
      ]
      if (
        best &&
        (rank[0] - best.rank[0] || higher(rank[1], best.rank[1]) || rank[2] - best.rank[2]) <= 0
      )
        continue
      best = {
        rank,
        value: name === property ? declaration.value : strokeColour(declaration.value),
      }
    }
  }
  return best?.value
}

/** An element in a given form, inside a fresh parent so sibling selectors read only what is set. */
function styled(className: string, attributes: Record<string, string>): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  document.createElement('div').append(element)
  return element
}

/** How much of the depth (or of a field's well) a fill is made of. */
function groundShare(fill: string | undefined): { ground: string; share: number } {
  const value = (fill ?? '').trim()
  if (/^var\(--color-depth\)$/.test(value)) return { ground: 'depth', share: 1 }
  const found = /var\(--(color-depth|field-well)\)\s+(\d+)%/.exec(value)
  return found
    ? { ground: found[1] === 'field-well' ? 'well' : 'depth', share: Number(found[2]) / 100 }
    : { ground: 'none', share: 0 }
}

/** The three forms a dust surface can wear. */
const FORMS = {
  css: { 'data-dust': 'css' },
  pointsOnly: { 'data-dust': 'canvas', 'data-dust-face': 'css', 'data-dust-phase': 'settled' },
  bodies: { 'data-dust': 'canvas', 'data-dust-phase': 'settled' },
} as const

describe('a held control in the CSS form (UI-68)', () => {
  const HELD: readonly Record<string, string>[] = [
    { 'aria-pressed': 'true' },
    { 'aria-selected': 'true' },
    { 'aria-checked': 'true' },
    { 'aria-current': 'page' },
    { 'aria-current': 'true' },
  ]
  const AT_REST: readonly Record<string, string>[] = [
    {},
    { 'aria-pressed': 'false' },
    { 'aria-selected': 'false' },
    { 'aria-checked': 'false' },
    { 'aria-current': 'false' },
  ]
  const px = (value: string | undefined) => Number.parseFloat(value ?? 'NaN')

  it('wears a denser stipple of larger grains, in the role tone, than the same control at rest', () => {
    for (const material of ['btn-outlined btn-c-neutral', 'btn-contained btn-c-primary']) {
      const stipple = (state: Record<string, string>) => {
        const element = styled(material, { ...FORMS.css, ...state })
        return {
          grain: px(cascaded(element, '--dust-grain')),
          pitch: px(cascaded(element, '--dust-pitch')),
          fine: px(cascaded(element, '--dust-pitch-fine')),
          width: cascaded(element, '--dust-width'),
        }
      }
      const rest = stipple({})
      expect(rest.pitch, material).toBeGreaterThan(0)
      for (const state of AT_REST) expect(stipple(state), material).toEqual(rest)
      for (const state of HELD) {
        const held = stipple(state)
        const label = `${material} ${JSON.stringify(state)}`
        expect(held.pitch, label).toBeLessThan(rest.pitch)
        expect(held.fine, label).toBeLessThan(rest.fine)
        expect(held.grain, label).toBeGreaterThan(rest.grain)
        // The same band: held is not accent.
        expect(held.width, label).toBe(rest.width)
      }
    }
    // The grains are painted from those properties, in the control's own ink.
    const before =
      /:is\(\.btn-contained, \.btn-outlined\)\[data-dust='css'\]::before\s*\{([^}]*)\}/.exec(
        baseCss,
      )?.[1] ?? ''
    expect(before).toMatch(/radial-gradient\(circle, var\(--dust-ink\) var\(--dust-grain\)/)
    expect(before).toMatch(/var\(--dust-pitch\) var\(--dust-pitch\)/)
    expect(before).toMatch(/var\(--dust-pitch-fine\) var\(--dust-pitch-fine\)/)
  })
})

/** Every leaf rule of a stylesheet, at any nesting depth (layers, media and supports alike). */
function leafRules(css: string): { selectors: string[]; declarations: [string, string][] }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: { selectors: string[]; declarations: [string, string][] }[] = []
  const stack: { prelude: string; start: number }[] = []
  let mark = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      stack.push({ prelude: text.slice(mark, i).split(';').at(-1)!.trim(), start: i + 1 })
      mark = i + 1
    } else if (text[i] === '}') {
      const block = stack.pop()!
      const body = text.slice(block.start, i)
      if (!block.prelude.startsWith('@') && !body.includes('{')) {
        rules.push({
          selectors: topLevel(block.prelude, ','),
          declarations: topLevel(body, ';').map((declaration) => {
            const colon = declaration.indexOf(':')
            return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()]
          }),
        })
      }
      mark = i + 1
    }
  }
  return rules
}

/**
 * The UI-66 guard: a hover or focus rule on `.btn-text` that draws a stroke or blurs the glyphs.
 * The keyboard focus ring is the shared `FOCUS_RING` utilities, which live outside `base.css`.
 */
function textHandStrokes(css: string): string[] {
  const found: string[] = []
  for (const rule of leafRules(css)) {
    const answering = rule.selectors.filter(
      (selector) =>
        selector.includes('.btn-text') &&
        /:hover|:focus|\.state-hover|\.state-focus/.test(selector),
    )
    if (answering.length === 0) continue
    for (const [name, value] of rule.declarations) {
      const edge =
        /^border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?$/.test(name) &&
        (name.endsWith('color') ? value : strokeColour(value)) !== 'transparent'
      if (
        edge ||
        name.startsWith('outline') ||
        name.startsWith('text-decoration') ||
        name.startsWith('-webkit-text-stroke') ||
        name === 'filter' ||
        /drop-shadow\(|blur\(/.test(value)
      ) {
        found.push(`${answering.join(', ')} { ${name}: ${value} }`)
      }
    }
  }
  return found
}

describe('a text control in the stylesheet (UI-44, UI-66)', () => {
  it('gives the label no stroke or blur on hover or focus, and fails on a dotted hover ring', () => {
    expect(textHandStrokes(baseCss)).toEqual([])
    const dottedRing = `@layer components {
  .btn-text:hover,
  .state-hover .btn-text {
    border-color: color-mix(in oklab, var(--btn-ink) 46%, transparent);
    filter: drop-shadow(0 0 6px color-mix(in oklab, var(--btn-c) 60%, transparent));
  }
}`
    expect(textHandStrokes(baseCss + dottedRing)).toHaveLength(2)
    for (const stroke of [
      '.btn-text:focus-visible { outline: 1px dotted var(--btn-ink) }',
      '.state-focus .btn-text { text-decoration: underline }',
      ".btn-text[data-dust='css']:hover { -webkit-text-stroke: 1px var(--btn-ink) }",
      '.btn-text:hover svg { filter: blur(1px) }',
    ]) {
      expect(textHandStrokes(`@layer components { ${stroke} }`), stroke).toHaveLength(1)
    }
    // At rest the edge stays, transparent and solid, for forced colours (UI-7).
    const rest = styled('btn-text btn-c-primary', {})
    expect(cascaded(rest, 'border-color')).toBe('transparent')
    const declared = componentRules.find((rule) => rule.selectors.includes('.btn-text'))
    expect(declared?.declarations.get('border')?.value).toBe('1px solid transparent')
  })

  it('stands in for the motes with a soft borderless wash in the role tone where no host draws them', () => {
    const inState = (state: string, attributes: Record<string, string>) => {
      const parent = document.createElement('div')
      parent.className = state
      const element = document.createElement('button')
      element.className = 'btn-text btn-c-secondary'
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
      parent.append(element)
      return element
    }
    for (const state of ['state-hover', 'state-focus']) {
      const css = inState(state, FORMS.css)
      expect(cascaded(css, 'background-color'), state).toMatch(
        /^color-mix\(in oklab, var\(--dust-ink\) \d+%, transparent\)$/,
      )
      expect(cascaded(css, 'border-color'), state).toBe('transparent')
      expect(cascaded(css, 'filter'), state).toBeUndefined()
      // A host draws the cloud: the control adds no CSS edge, wash or glow of its own.
      for (const form of [FORMS.bodies, FORMS.pointsOnly]) {
        const drawn = inState(state, form)
        expect(cascaded(drawn, 'background-color'), state).toBe('transparent')
        expect(cascaded(drawn, 'border-color'), state).toBe('transparent')
        expect(cascaded(drawn, 'box-shadow') ?? 'none', state).toBe('none')
        expect(cascaded(drawn, 'filter'), state).toBeUndefined()
      }
    }
    // The pointer and the keyboard take the same wash as the static specimens.
    const wash = componentRules.find((rule) =>
      rule.selectors.includes(".btn-text[data-dust='css']:is(:hover, :focus-visible)"),
    )
    expect(wash?.declarations.get('background-color')?.value).toMatch(/var\(--dust-ink\)/)
  })

  it('seats the label in a soft depth shade, never a traced 1px outline', () => {
    const rule = componentRules.find((candidate) => candidate.selectors.includes('.btn-text'))
    const layers = topLevel(rule?.declarations.get('text-shadow')?.value ?? '', ',')
    // Eight layers of the depth, as dense as before, so the floor over a bright sky holds.
    expect(layers).toHaveLength(8)
    for (const layer of layers) {
      const [x, y, blur] = layer.split(/\s+/).map((part) => Number.parseFloat(part))
      expect([x, y], layer).toEqual([0, 0])
      expect(blur, layer).toBeGreaterThanOrEqual(2)
      expect(layer).toMatch(/var\(--seat\)/)
    }
  })
})

describe('dust material under a points-only host', () => {
  const MATERIALS = [
    'dust-surface',
    'toast-surface',
    'tooltip-surface',
    'field-surface',
    'btn-contained btn-c-primary',
    'btn-outlined btn-c-neutral',
    'badge badge-primary',
  ]

  it('keeps the face the CSS form paints, and gives up only the edge', () => {
    for (const material of MATERIALS) {
      for (const emphasis of ['normal', 'accent']) {
        const form = (attributes: Record<string, string>) =>
          styled(material, { ...attributes, 'data-dust-emphasis': emphasis })
        const css = cascaded(form(FORMS.css), 'background-color')
        const pointsOnly = cascaded(form(FORMS.pointsOnly), 'background-color')
        expect(groundShare(css).share, material).toBeGreaterThan(0)
        expect(groundShare(pointsOnly), material).toEqual(groundShare(css))
        expect(pointsOnly, material).toBe(css)
        for (const edge of ['border-color', 'outline-color']) {
          expect(cascaded(form(FORMS.pointsOnly), edge), `${material} ${edge}`).toBe('transparent')
          expect(cascaded(form(FORMS.bodies), edge), `${material} ${edge}`).toBe('transparent')
        }
        // Under a host that draws bodies the face is the canvas's.
        expect(cascaded(form(FORMS.bodies), 'background-color'), material).toBe('transparent')
      }
    }
  })

  it('casts each material class its lift from the theme shadow steps, by the kind it registers as', () => {
    // The same kind → step map the renderer casts under a body it draws (UI-42, UI-65): a
    // control `sm`, a panel `md`, a popover, toast, tooltip or dialog `lg`.
    const LIFT: readonly [string, Record<string, string>, 'sm' | 'md' | 'lg'][] = [
      ['btn-contained btn-c-primary', {}, 'sm'],
      ['btn-outlined btn-c-neutral', {}, 'sm'],
      ['field-surface', {}, 'sm'],
      ['glass-subtle', {}, 'sm'],
      ['dust-surface', {}, 'md'],
      ['dust-surface', { role: 'menu' }, 'lg'],
      ['dust-surface', { 'aria-modal': 'true' }, 'lg'],
      ['toast-surface', {}, 'lg'],
      ['tooltip-surface', {}, 'lg'],
    ]
    const steps = /var\(--shadow-(sm|md|lg)\)/g
    for (const [material, extra, step] of LIFT) {
      for (const [form, attributes] of [
        ['css', FORMS.css],
        ['points only', FORMS.pointsOnly],
      ] as const) {
        const shadow = cascaded(styled(material, { ...attributes, ...extra }), 'box-shadow') ?? ''
        const cast = [...shadow.matchAll(steps)].map((match) => match[1])
        expect(cast, `${material} ${JSON.stringify(extra)} ${form}`).toEqual([step])
        // The lift is the only outer depth shadow: no blur of the depth from before the steps.
        expect(shadow, material).not.toMatch(/0 0 (26|14)px/)
      }
      // A host that draws the body casts the lift itself, so the CSS drops it.
      expect(
        cascaded(styled(material, { ...FORMS.bodies, ...extra }), 'box-shadow'),
        material,
      ).toBe('none')
    }
  })

  it('keeps a field its well, and the same face on a pressed or on-scene badge', () => {
    expect(
      groundShare(cascaded(styled('field-surface', FORMS.pointsOnly), 'background-color')),
    ).toMatchObject({ ground: 'well' })
    const extras: Record<string, string>[] = [{ 'aria-pressed': 'true' }, { 'data-on-scene': '' }]
    for (const extra of extras) {
      const css = cascaded(
        styled('badge badge-danger', { ...FORMS.css, ...extra }),
        'background-color',
      )
      const points = cascaded(
        styled('badge badge-danger', { ...FORMS.pointsOnly, ...extra }),
        'background-color',
      )
      expect(points).toBe(css)
    }
  })
})

describe('Dialog', () => {
  it('reads over the brightest sky: a near-black face over a deep scrim clears AA', async () => {
    const view = render(
      <Dialog open title="Star" onClose={() => {}} closeLabel="Close">
        Content
      </Dialog>,
    )
    await act(async () => {})
    const panel = screen.getByRole('dialog')
    expect(panel).toHaveClass('dust-surface')
    expect(panel).toHaveAttribute('aria-modal', 'true')
    expect(panel.previousElementSibling).toHaveClass('dust-modal-scrim')
    view.unmount()

    const css = readFileSync(join(process.cwd(), 'src', 'base.css'), 'utf8')
    const depthShare = (selector: string) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/,\s*/g, ',\\s*')
      const body = new RegExp(`(?:^|[}/])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)?.[1] ?? ''
      const fill = /background-color:\s*([^;]+);/.exec(body)?.[1] ?? ''
      if (/^var\(--color-depth\)$/.test(fill.trim())) return 1
      const share = /var\(--color-depth\)\s+(\d+)%/.exec(fill)?.[1]
      return share === undefined ? 0 : Number(share) / 100
    }
    // The face every reading dust surface wears, and the opaque one a modal wears without a host.
    const face = depthShare(
      '.dust-surface, .toast-surface, .tooltip-surface, .glass-subtle, .glass, .glass-strong',
    )
    expect(face).toBeGreaterThanOrEqual(0.9)
    expect(depthShare(".dust-surface[aria-modal='true'][data-dust='css']")).toBe(1)
    const scrim = depthShare('.dust-modal-scrim')
    expect(scrim).toBeGreaterThanOrEqual(0.8)

    // Under a points-only host the face and the dim stay the CSS's: the canvas draws neither.
    const pointsOnly = (className: string, attributes: Record<string, string> = {}) =>
      groundShare(
        cascaded(styled(className, { ...FORMS.pointsOnly, ...attributes }), 'background-color'),
      ).share
    expect(pointsOnly('dust-surface')).toBeGreaterThanOrEqual(0.9)
    expect(pointsOnly('dust-surface', { 'aria-modal': 'true' })).toBe(1)
    const modal = styled('dust-surface', { ...FORMS.pointsOnly, 'aria-modal': 'true' })
    const dim = document.createElement('div')
    dim.className = 'dust-scrim'
    modal.before(dim)
    expect(groundShare(cascaded(dim, 'background-color')).share).toBe(scrim)
    // A host that draws bodies dims the sky itself, so there the DOM layer stays clear.
    modal.removeAttribute('data-dust-face')
    expect(cascaded(dim, 'background-color')).toBe('transparent')

    /** Encoded sRGB, 0–1 per channel, as the browser composites it. */
    const srgb = (color: string): [number, number, number] => {
      const lch = parseOklch(color)
      if (lch) {
        const { r, g, b } = oklchToLinearRgb(lch)
        return [r, g, b].map((v) => encodeLinear(Math.min(1, Math.max(0, v)))) as [
          number,
          number,
          number,
        ]
      }
      const { r, g, b } = parseHex(color)
      return [r / 255, g / 255, b / 255]
    }
    const over = (top: string, alpha: number, ground: [number, number, number]) =>
      srgb(top).map((v, i) => alpha * v + (1 - alpha) * ground[i]!) as [number, number, number]
    const hex = (c: [number, number, number]) =>
      linearRgbToHex(
        c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [
          number,
          number,
          number,
        ],
      )

    const sky = showcaseEmotions(MAX_SHOWCASE_EMOTIONS)
      .map((slice) => slice.color)
      .sort((a, b) => relativeLuminance(b) - relativeLuminance(a))[0]!
    for (const theme of Object.values(themes)) {
      const { depth, text } = theme.palette
      const ground = over(depth, face, over(depth, scrim, srgb(sky)))
      expect(contrastRatio(text, hex(ground))).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
    }
  })

  it('defaults to accent dust and hands its scrim over only when the host takes the dialog', async () => {
    const before = dustRegistry.surfaces().length
    const view = render(
      <Dialog open title="Star" onClose={() => {}} closeLabel="Close">
        Content
      </Dialog>,
    )
    await act(async () => {})
    const panel = screen.getByRole('dialog')
    const record = dustRegistry.surfaces()[before]!
    expect(record).toMatchObject({ scrim: true, emphasis: 'accent' })
    expect(panel.previousElementSibling).toHaveClass('dust-modal-scrim')
    const host = dustRegistry.attachHost()
    try {
      await act(async () => host.claim(record.id, true))
      expect(panel.previousElementSibling).toHaveClass('dust-scrim')
      expect(panel.previousElementSibling).not.toHaveClass('dust-modal-scrim')
    } finally {
      await act(async () => host.release())
    }
    expect(panel.previousElementSibling).toHaveClass('dust-modal-scrim')
    view.unmount()
  })

  it('traps focus, closes on Escape, and restores focus', async () => {
    const user = userEvent.setup()
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Confirm" closeLabel="Close">
            <button type="button">Inner</button>
          </Dialog>
        </>
      )
    }
    render(<Host />)
    const opener = screen.getByRole('button', { name: 'Open' })
    await user.click(opener)

    const dialog = screen.getByRole('dialog', { name: 'Confirm' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    // Focus moved into the dialog.
    expect(dialog.contains(document.activeElement)).toBe(true)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // Focus returned to the trigger.
    expect(opener).toHaveFocus()
  })

  // The sheet's swipe, which is the way out a thumb reaches for before it finds the ✕. jsdom has
  // neither a PointerEvent constructor nor a media query that evaluates, and the gesture needs both:
  // it reads clientY off the pointer and asks whether this screen is the shape with a bottom edge to
  // leave through.
  class TestPointerEvent extends MouseEvent {
    readonly isPrimary: boolean
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.isPrimary = init.isPrimary ?? true
    }
  }

  function stubViewport(sheet: boolean) {
    vi.stubGlobal('PointerEvent', TestPointerEvent)
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: sheet,
      media,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  /** Drag the grab surface (the title band) down by `travel` and let go. */
  function swipeDown(travel: number) {
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Confirm' }), { clientY: 100 })
    fireEvent.pointerMove(window, { clientY: 100 + travel })
    fireEvent.pointerUp(window, { clientY: 100 + travel })
  }

  function renderSheet(onClose: () => void) {
    render(
      <Dialog open onClose={onClose} title="Confirm" closeLabel="Close">
        <button type="button">Inner</button>
      </Dialog>,
    )
  }

  function ControlledDialog({ pending, onClose }: { pending: boolean; onClose: () => void }) {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Reopen
        </button>
        <Dialog
          open={open}
          onClose={() => {
            onClose()
            if (!pending) setOpen(false)
          }}
          title="Confirm"
          closeLabel="Close"
        >
          <p>{pending ? 'Pending operation' : 'Completed result'}</p>
        </Dialog>
      </>
    )
  }

  it('keeps a refused swipe visible through the pending operation and its result', async () => {
    stubViewport(true)
    const onClose = vi.fn()
    const mounted = render(<ControlledDialog pending onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Confirm' })

    swipeDown(SHEET_GESTURE.dialogDismissPx + 1)

    expect(onClose).toHaveBeenCalledOnce()
    expect(dialog).toBeInTheDocument()
    expect(dialog.style.opacity).not.toBe('0')
    expect(dialog.style.transform).not.toBe('translate3d(0, 100%, 0)')
    mounted.rerender(<ControlledDialog pending={false} onClose={onClose} />)
    expect(screen.getByText('Completed result')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Confirm' })).toBe(dialog)
    expect(dialog.style.opacity).not.toBe('0')
    expect(dialog.style.transform).not.toBe('translate3d(0, 100%, 0)')

    // A later accepted close follows the ordinary leave, not a stale rejected throw.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(dialog).toHaveClass('dialog-leave')
    expect(dialog.style.opacity).not.toBe('0')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('retains an accepted swipe throw until the controlled presence exit completes', () => {
    stubViewport(true)
    vi.useFakeTimers()
    try {
      const onClose = vi.fn()
      render(<ControlledDialog pending={false} onClose={onClose} />)
      const dialog = screen.getByRole('dialog', { name: 'Confirm' })

      swipeDown(SHEET_GESTURE.dialogDismissPx + 1)

      expect(onClose).toHaveBeenCalledOnce()
      expect(dialog.style.opacity).toBe('0')
      expect(dialog.style.transform).toBe('translate3d(0, 100%, 0)')
      expect(dialog).not.toHaveClass('dialog-leave')
      act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs - 1))
      expect(dialog).toBeInTheDocument()
      act(() => vi.advanceTimersByTime(1))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    } finally {
      cleanup()
      vi.useRealTimers()
    }
  })

  it('restores a dialog reopened before its swipe exit unmounts', () => {
    stubViewport(true)
    vi.useFakeTimers()
    try {
      render(<ControlledDialog pending={false} onClose={vi.fn()} />)
      const dialog = screen.getByRole('dialog', { name: 'Confirm' })
      swipeDown(SHEET_GESTURE.dialogDismissPx + 1)
      expect(dialog.style.opacity).toBe('0')
      act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs / 2))

      fireEvent.click(screen.getByRole('button', { name: 'Reopen' }))

      expect(screen.getByRole('dialog', { name: 'Confirm' })).toBe(dialog)
      expect(dialog.style.opacity).not.toBe('0')
      expect(dialog.style.transform).not.toBe('translate3d(0, 100%, 0)')
      expect(dialog).toHaveClass('dialog-enter')
      act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs))
      expect(dialog).toBeInTheDocument()
    } finally {
      cleanup()
      vi.useRealTimers()
    }
  })

  it('still closes a controlled dialog through its scrim', async () => {
    const onClose = vi.fn()
    render(<ControlledDialog pending={false} onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Confirm' })

    fireEvent.click(dialog.previousElementSibling!)

    expect(onClose).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('closes when a bottom sheet is swiped down', () => {
    stubViewport(true)
    const onClose = vi.fn()
    renderSheet(onClose)

    swipeDown(160)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('springs back instead of closing when the drag is only a nudge', () => {
    stubViewport(true)
    const onClose = vi.fn()
    renderSheet(onClose)

    swipeDown(12)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Confirm' })).toBeInTheDocument()
  })

  it('ignores the swipe on a wide screen, where a centred modal has no edge to leave by', () => {
    stubViewport(false)
    const onClose = vi.fn()
    renderSheet(onClose)

    swipeDown(160)
    expect(onClose).not.toHaveBeenCalled()
  })

  // The scrim-less Sheet's own handle, which does one more thing than the Dialog's: it gives height
  // back to the scene the surface is about. jsdom lays nothing out, so the panel is told how tall it
  // is — the gesture measures the sheet it starts from, and a 0-height panel has nothing to resize.
  describe('Sheet handle', () => {
    /** The generated viewport-ratio bounds applied to jsdom's 768px viewport. */
    const SHORTEST = Math.round(768 * SHEET_GESTURE.shortestViewportRatio)
    const TALLEST = Math.round(768 * SHEET_GESTURE.tallestViewportRatio)

    function renderResizableSheet(
      onClose: () => void,
      closeDisabled = false,
      height = 500,
      acceptClose = true,
    ) {
      // A fake layout that answers with the height the gesture last chose, since the gesture reads the
      // sheet it is starting from and jsdom would answer 0 for every element forever.
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const chosen = this.style.getPropertyValue('--sheet-height')
        return { height: chosen ? Number.parseFloat(chosen) : height } as DOMRect
      })
      function Host() {
        const [open, setOpen] = useState(true)
        const [completed, setCompleted] = useState(false)
        return (
          <>
            <button type="button" onClick={() => setOpen(true)}>
              Reopen
            </button>
            <button type="button" onClick={() => setCompleted(true)}>
              Complete operation
            </button>
            <Sheet
              open={open}
              onClose={() => {
                onClose()
                if (acceptClose) setOpen(false)
              }}
              title="Decorate"
              closeLabel="Close"
              closeDisabled={closeDisabled}
            >
              {completed ? <p>Completed result</p> : <button type="button">Inner</button>}
            </Sheet>
          </>
        )
      }
      render(<Host />)
      return screen.getByRole('region', { name: 'Decorate' })
    }

    /** Drag the grab surface (the handle band) by `travel` — negative is upward — and let go. */
    function dragHandle(travel: number) {
      fireEvent.pointerDown(screen.getByRole('heading', { name: 'Decorate' }), { clientY: 400 })
      fireEvent.pointerMove(window, { clientY: 400 + travel })
      fireEvent.pointerUp(window, { clientY: 400 + travel })
    }

    const chosenHeight = (panel: HTMLElement) => panel.style.getPropertyValue('--sheet-height')

    it('reopens visibly after an accepted swipe exit fully unmounts the panel', () => {
      stubViewport(true)
      vi.useFakeTimers()
      try {
        const onClose = vi.fn()
        const panel = renderResizableSheet(onClose)
        dragHandle(500 - SHORTEST + SHEET_GESTURE.resizeDismissPx + 1)
        const height = chosenHeight(panel)

        expect(onClose).toHaveBeenCalledOnce()
        expect(panel.style.opacity).toBe('0')
        expect(panel.style.transform).toBe('translate3d(0, 100%, 0)')
        expect(panel).not.toHaveClass('sheet-leave')
        act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs - 1))
        expect(panel).toBeInTheDocument()
        act(() => vi.advanceTimersByTime(1))
        expect(screen.queryByRole('region', { name: 'Decorate' })).not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Reopen' }))

        const reopened = screen.getByRole('region', { name: 'Decorate' })
        expect(reopened).not.toBe(panel)
        expect(chosenHeight(reopened)).toBe(height)
        expect(reopened.style.opacity).not.toBe('0')
        expect(reopened.style.transform).not.toBe('translate3d(0, 100%, 0)')
      } finally {
        cleanup()
        vi.useRealTimers()
      }
    })

    it('keeps a Sheet reopened during its swipe exit visible past the old deadline', () => {
      stubViewport(true)
      vi.useFakeTimers()
      try {
        const panel = renderResizableSheet(vi.fn())
        dragHandle(500 - SHORTEST + SHEET_GESTURE.resizeDismissPx + 1)
        const height = chosenHeight(panel)
        act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs / 2))
        fireEvent.click(screen.getByRole('button', { name: 'Reopen' }))
        act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs))

        expect(screen.getByRole('region', { name: 'Decorate' })).toBe(panel)
        expect(chosenHeight(panel)).toBe(height)
        expect(panel.style.opacity).not.toBe('0')
        expect(panel.style.transform).not.toBe('translate3d(0, 100%, 0)')
        // The old timeout must not shorten a subsequent ordinary close's presence.
        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
        expect(panel).toHaveClass('sheet-leave')
        act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs - 1))
        expect(panel).toBeInTheDocument()
        act(() => vi.advanceTimersByTime(1))
        expect(screen.queryByRole('region', { name: 'Decorate' })).not.toBeInTheDocument()
      } finally {
        cleanup()
        vi.useRealTimers()
      }
    })

    it('springs back when the retained parent refuses a swipe and updates its body', () => {
      stubViewport(true)
      const onClose = vi.fn()
      const panel = renderResizableSheet(onClose, false, 500, false)

      dragHandle(500 - SHORTEST + SHEET_GESTURE.resizeDismissPx + 1)
      const height = chosenHeight(panel)
      expect(onClose).toHaveBeenCalledOnce()
      fireEvent.click(screen.getByRole('button', { name: 'Complete operation' }))

      expect(screen.getByText('Completed result')).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Decorate' })).toBe(panel)
      expect(chosenHeight(panel)).toBe(height)
      expect(panel.style.opacity).not.toBe('0')
      expect(panel.style.transform).not.toBe('translate3d(0, 100%, 0)')
    })

    it('retains a nonthrow chosen height across ordinary close and reopen', () => {
      stubViewport(true)
      vi.useFakeTimers()
      try {
        const onClose = vi.fn()
        const panel = renderResizableSheet(onClose)
        dragHandle(120)
        const height = chosenHeight(panel)
        expect(height).not.toBe('')
        expect(onClose).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
        act(() => vi.advanceTimersByTime(SHEET_GESTURE.settleMs))
        expect(screen.queryByRole('region', { name: 'Decorate' })).not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Reopen' }))

        const reopened = screen.getByRole('region', { name: 'Decorate' })
        expect(chosenHeight(reopened)).toBe(height)
        expect(reopened.style.opacity).not.toBe('0')
        expect(reopened.style.transform).not.toBe('translate3d(0, 100%, 0)')
      } finally {
        cleanup()
        vi.useRealTimers()
      }
    })

    it('starts with no height of its own, so an untouched sheet is whatever its content makes it', () => {
      stubViewport(true)
      const panel = renderResizableSheet(vi.fn())

      expect(chosenHeight(panel)).toBe('')
    })

    it('shortens as the handle is pulled down, without letting the sheet go', () => {
      stubViewport(true)
      const onClose = vi.fn()
      const panel = renderResizableSheet(onClose)

      dragHandle(120)

      expect(chosenHeight(panel)).toBe('380px')
      expect(onClose).not.toHaveBeenCalled()
    })

    it('stops at the short end and lets go only when the pull carries on past it', () => {
      stubViewport(true)
      const onClose = vi.fn()
      const panel = renderResizableSheet(onClose)

      // All the way down to the short end — held, because reaching the end is not yet leaving.
      dragHandle(500 - SHORTEST)
      expect(chosenHeight(panel)).toBe(`${SHORTEST}px`)
      expect(onClose).not.toHaveBeenCalled()

      dragHandle(500 - SHORTEST + 120)
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('collapses on a tap and comes back on the next one, so the height is not drag-only', () => {
      stubViewport(true)
      const panel = renderResizableSheet(vi.fn())

      dragHandle(0)
      expect(chosenHeight(panel)).toBe(`${SHORTEST}px`)

      // Back to the height it had on its own, rather than up into glass its content never filled.
      dragHandle(0)
      expect(chosenHeight(panel)).toBe('')
    })

    it('refuses to leave while its host is mid-commit, and still gets out of the way', () => {
      stubViewport(true)
      const onClose = vi.fn()
      const panel = renderResizableSheet(onClose, true)

      dragHandle(500 - SHORTEST + 200)

      expect(onClose).not.toHaveBeenCalled()
      expect(chosenHeight(panel)).toBe(`${SHORTEST}px`)
    })

    it('takes no height from a drag on the wide-screen shape, which owns the whole edge', () => {
      stubViewport(false)
      const onClose = vi.fn()
      const panel = renderResizableSheet(onClose)

      dragHandle(120)

      expect(chosenHeight(panel)).toBe('')
      expect(onClose).not.toHaveBeenCalled()
    })

    it('never grows a sheet its content never filled, and still lets that one go', () => {
      stubViewport(true)
      const onClose = vi.fn()
      // Shorter than the short end already: there is no height to give back, so a pull down is only
      // ever about leaving — and it must not JUMP up to the bound on the way.
      const panel = renderResizableSheet(onClose, false, 180)

      // Held at its own height: below the floor the sheet travels rather than shrinking.
      dragHandle(20)
      expect(chosenHeight(panel)).toBe('180px')
      expect(onClose).not.toHaveBeenCalled()

      dragHandle(140)
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('cannot be pulled taller than the sheet is allowed to be', () => {
      stubViewport(true)
      const panel = renderResizableSheet(vi.fn())

      dragHandle(-400)

      expect(chosenHeight(panel)).toBe(`${TALLEST}px`)
    })
  })
})

describe('Menu', () => {
  const items = [
    { value: 'history', label: 'History', onSelect: vi.fn() },
    { value: 'delete', label: 'Delete', tone: 'danger' as const, onSelect: vi.fn() },
  ]

  function renderMenu() {
    render(
      <Menu
        ariaLabel="Star actions"
        items={items}
        trigger={<IconButton label="Actions" icon={<span />} />}
      />,
    )
    return screen.getByRole('button', { name: 'Actions' })
  }

  it('opens from its trigger, announces the expansion, and closes on a choice', async () => {
    const user = userEvent.setup()
    const trigger = renderMenu()
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const list = screen.getByRole('menu', { name: 'Star actions' })
    expect(list).toBeInTheDocument()

    await user.click(screen.getByRole('menuitem', { name: 'History' }))
    expect(items[0]!.onSelect).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    // The chosen item is gone, so the keyboard has to land somewhere deliberate — otherwise it falls
    // to the document body, outside whatever focus trap the composing surface has armed.
    expect(trigger).toHaveFocus()
  })

  it('walks the items with the arrow keys and wraps at both ends', async () => {
    const user = userEvent.setup()
    await user.click(renderMenu())
    expect(screen.getByRole('menuitem', { name: 'History' })).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'History' })).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus()
  })

  // The reason Escape is stopped inside the menu: composed in a Dialog, the surface's own focus trap
  // is listening for the same key, and dismissing a list must not dismiss the panel holding it.
  it('closes only itself on Escape when composed inside a Dialog', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Dialog open onClose={onClose} title="Star" closeLabel="Close">
        <Menu
          ariaLabel="Star actions"
          items={items}
          trigger={<IconButton label="Actions" icon={<span />} />}
        />
      </Dialog>,
    )
    await user.click(screen.getByRole('button', { name: 'Actions' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Star' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus()
  })

  it('dismisses when the press lands outside it', async () => {
    render(
      <>
        <button type="button">Elsewhere</button>
        <Menu
          ariaLabel="Star actions"
          items={items}
          trigger={<IconButton label="Actions" icon={<span />} />}
        />
      </>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Actions' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})

describe('ObscuredText', () => {
  it('draws the lost runs as smears and leaves the legible ones alone', () => {
    const { container } = render(
      <ObscuredText
        spans={[
          { text: '겨울 바다에서 ', obscured: false },
          { text: 'xxxx', obscured: true },
          { text: ' 헤엄쳤다', obscured: false },
        ]}
      />,
    )
    const smears = container.querySelectorAll('.obscured-run')
    expect(smears).toHaveLength(1)
    expect(smears[0]).toHaveTextContent('xxxx')
    // The surviving skeleton is plain text — the loss is shown, never announced.
    expect(container.textContent).toBe('겨울 바다에서 xxxx 헤엄쳤다')
  })
})

describe('Toast', () => {
  it('passes the semantic colour to the particles without a second border', async () => {
    const before = dustRegistry.surfaces().length
    render(
      <Toast open variant="warning" onOpenChange={() => {}}>
        Careful
      </Toast>,
    )
    await act(async () => {})
    expect(dustRegistry.surfaces()[before]).toMatchObject({
      tone: 'warning',
      emphasis: 'normal',
      aboveScrim: true,
    })
    expect(screen.getByRole('alert')).not.toHaveClass('border-warning')
  })

  it('uses an assertive alert for danger and auto-dismisses', () => {
    vi.useFakeTimers()
    try {
      const onOpenChange = vi.fn()
      render(
        <Toast open variant="danger" durationMs={3000} onOpenChange={onOpenChange}>
          Saved
        </Toast>,
      )
      expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive')
      vi.advanceTimersByTime(3000)
      expect(onOpenChange).toHaveBeenCalledWith(false)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('Alert', () => {
  // The distinction the primitive exists to keep: a failure interrupts, a consequence being offered
  // is announced politely. A screen that picks the wrong one either shouts or goes unheard.
  it('interrupts for a failure and stays polite for an offered consequence', () => {
    const { rerender } = render(<Alert variant="danger">It did not go through</Alert>)
    expect(screen.getByRole('alert')).toHaveTextContent('It did not go through')

    rerender(
      <Alert variant="warning" live="status">
        Kept as a diary
      </Alert>,
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Kept as a diary')
  })

  it('registers one dust surface in the role tone of its variant', async () => {
    const before = dustRegistry.surfaces().length
    render(
      <>
        <Alert variant="info">Info</Alert>
        <Alert variant="success">Success</Alert>
        <Alert variant="warning">Warning</Alert>
        <Alert variant="danger">Danger</Alert>
      </>,
    )
    await act(async () => {})
    expect(dustRegistry.surfaces().slice(before)).toMatchObject([
      { kind: 'tooltip', tone: 'primary' },
      { kind: 'tooltip', tone: 'success' },
      { kind: 'tooltip', tone: 'warning' },
      { kind: 'tooltip', tone: 'danger' },
    ])
  })

  it('wears the CSS form without a host and the canvas form under one', async () => {
    const before = dustRegistry.surfaces().length
    render(<Alert variant="warning">Careful</Alert>)
    await act(async () => {})
    const alert = screen.getByRole('alert')
    expect(alert).toHaveAttribute('data-dust', 'css')
    const host = dustRegistry.attachHost()
    try {
      await act(async () => host.claim(dustRegistry.surfaces()[before]!.id, true))
      expect(alert).toHaveAttribute('data-dust', 'canvas')
    } finally {
      await act(async () => host.release())
    }
    expect(alert).toHaveAttribute('data-dust', 'css')
  })

  it('draws its rim as a dotted stipple, and keeps the whisper fill under a transparent border over points', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'base.css'), 'utf8')
    const rule = (selector: string) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(?:^|[}/])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)?.[1] ?? ''
    }
    expect(rule('.alert')).toMatch(/border:\s*1px dotted/)
    expect(rule('.alert')).not.toMatch(/\bsolid\b/)
    const form = styled('alert alert-danger', {
      'data-dust': 'canvas',
      'data-dust-phase': 'settled',
    })
    expect(cascaded(form, 'border-color')).toBe('transparent')
    expect(cascaded(form, 'background-color')).toMatch(/var\(--alert-c\)\s+10%/)
  })
})

describe('accessible-name fallbacks', () => {
  it('names a labelless Switch via ariaLabel', () => {
    render(<Switch ariaLabel="Wifi" />)
    expect(screen.getByRole('switch', { name: 'Wifi' })).toBeInTheDocument()
  })

  it('names a titleless Dialog via ariaLabel', () => {
    render(
      <Dialog open ariaLabel="Settings" onClose={() => {}} closeLabel="Close">
        <span>body</span>
      </Dialog>,
    )
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument()
  })
})

describe('Tooltip', () => {
  it('describes the focusable trigger when shown', async () => {
    const user = userEvent.setup()
    render(
      <>
        <span id="help-description">Existing description</span>
        <Tooltip content="More info">
          <button type="button" aria-describedby="help-description">
            Help
          </button>
        </Tooltip>
      </>,
    )
    const trigger = screen.getByRole('button', { name: 'Help' })
    expect(trigger).toHaveAttribute('aria-describedby', 'help-description')
    await user.tab()
    expect(trigger).toHaveFocus()
    const tip = screen.getByRole('tooltip')
    expect(trigger).toHaveAttribute('aria-describedby', `help-description ${tip.id}`)
    expect(tip).toHaveTextContent('More info')
    expect(dustRegistry.surfaces().find((surface) => surface.kind === 'tooltip')).toMatchObject({
      aboveScrim: true,
    })
  })

  it('dismisses on Escape and waits for fresh focus inside a dialog', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Dialog open onClose={onClose} title="Star" closeLabel="Close">
        <Tooltip content="More info" press>
          <button type="button">Help</button>
        </Tooltip>
        <button type="button">Another action</button>
      </Dialog>,
    )
    const trigger = screen.getByRole('button', { name: 'Help' })
    await user.tab()
    expect(trigger).toHaveFocus()
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(onClose).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    await user.tab()
    await user.tab({ shift: true })
    expect(trigger).toHaveFocus()
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    await user.keyboard('{Escape}{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('presentational primitives', () => {
  it('VisuallyHidden keeps content in the a11y tree', () => {
    render(<VisuallyHidden>Status</VisuallyHidden>)
    expect(screen.getByText('Status')).toHaveClass('cosimosi-sr-only')
  })

  it('Badge and Skeleton render', () => {
    render(
      <>
        <Badge variant="success">New</Badge>
        <Skeleton width={120} height={16} />
      </>,
    )
    expect(screen.getByText('New')).toBeInTheDocument()
  })
})

// UI-70: a control that holds focus when a Dialog or Sheet covers it hands focus to that surface and
// has it back when the surface closes. jsdom lays nothing out, so the boxes are given.
describe('focus under a covering surface (UI-70)', () => {
  function CoveredChrome() {
    const ref = useCoveredChrome<HTMLButtonElement>()
    return (
      <button ref={ref} type="button">
        balance
      </button>
    )
  }

  function Screen({ surface, open }: { surface: 'sheet' | 'dialog'; open: boolean }) {
    return (
      <>
        <Button>press</Button>
        <CoveredChrome />
        {surface === 'sheet' ? (
          <Sheet open={open} onClose={() => {}} closeLabel="close" ariaLabel="side">
            <button type="button">inner</button>
          </Sheet>
        ) : (
          <Dialog open={open} onClose={() => {}} closeLabel="close" ariaLabel="modal">
            <button type="button">inner</button>
          </Dialog>
        )}
      </>
    )
  }

  // Spied on `HTMLElement.prototype`, where an earlier suite's spy lives: a spy on the parent
  // prototype would never be reached.
  const layout = () =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const surface = this.closest('section, [role="dialog"]')
      if (surface === this) return { left: 600, top: 0, width: 300, height: 800 } as DOMRect
      if (surface) return { left: 620, top: 100, width: 80, height: 30 } as DOMRect
      return { left: 620, top: 20, width: 80, height: 30 } as DOMRect
    })
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, SHEET_GESTURE.settleMs + 100))
    })

  it.each([
    ['sheet', 'dust control', 'press'],
    ['sheet', 'element that wears no dust', 'balance'],
    ['dialog', 'dust control', 'press'],
    ['dialog', 'element that wears no dust', 'balance'],
  ] as const)(
    'a %s takes focus from a covered %s and gives it back on close',
    async (surface, _kind, name) => {
      const rects = layout()
      try {
        const view = render(<Screen surface={surface} open={false} />)
        await act(async () => {})
        const control = screen.getByRole('button', { name })
        control.focus()
        expect(document.activeElement).toBe(control)

        view.rerender(<Screen surface={surface} open />)
        await act(async () => {})
        await act(async () => {})
        expect(control.hasAttribute('data-dust-covered')).toBe(true)
        // Not dropped to the body: it sits in the surface that covers it.
        const covering = document.querySelector(
          surface === 'sheet' ? 'section' : '[role="dialog"]',
        )!
        expect(document.activeElement).not.toBe(document.body)
        expect(covering.contains(document.activeElement)).toBe(true)

        view.rerender(<Screen surface={surface} open={false} />)
        await act(async () => {})
        await settle()
        expect(control.hasAttribute('data-dust-covered')).toBe(false)
        expect(document.activeElement).toBe(control)
      } finally {
        rects.mockRestore()
      }
    },
  )

  it('leaves focus alone for a control that did not hold it', async () => {
    const rects = layout()
    try {
      const view = render(<Screen surface="sheet" open={false} />)
      await act(async () => {})
      const other = screen.getByRole('button', { name: 'balance' })
      screen.getByRole('button', { name: 'press' }).focus()
      view.rerender(<Screen surface="sheet" open />)
      await act(async () => {})
      await act(async () => {})
      view.rerender(<Screen surface="sheet" open={false} />)
      await act(async () => {})
      await settle()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'press' }))
      expect(document.activeElement).not.toBe(other)
    } finally {
      rects.mockRestore()
    }
  })

  it('a Sheet takes focus by hand-over alone: no trap and no Escape binding (UI-51)', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(
      <>
        <button type="button">outside</button>
        <Sheet open onClose={onClose} closeLabel="close" ariaLabel="side">
          <button type="button">inner</button>
        </Sheet>
      </>,
    )
    await act(async () => {})
    const panel = document.querySelector('section')!
    expect(panel.tabIndex).toBe(-1)
    // Nothing moved focus in on open: the sheet traps nothing.
    expect(panel.contains(document.activeElement)).toBe(false)
    screen.getByRole('button', { name: 'inner' }).focus()
    await user.tab()
    // Past the last control, Tab leaves the sheet rather than wrapping.
    expect(panel.contains(document.activeElement)).toBe(false)
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })
})
