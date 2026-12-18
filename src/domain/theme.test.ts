import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  THEMES,
  SEMANTIC,
  ENGINEERING_ACCENTS,
  ROOM_ACCENTS,
  parseHex,
  luminance,
  contrastRatio,
  contrastOk,
  toHexSafe,
  type ThemeId,
} from './theme'

const THEME_IDS: ThemeId[] = ['midnight', 'ember', 'orchid', 'paper']

/**
 * Контраст-пары (§10.1, 17.1): text/muted/accent(dom) на bg каждой темы,
 * порог 4.5:1. Проверяем именно значения из домена, чтобы CSS-файл
 * не мог разъехаться с тем, что рисует JS (canvas-карточки ShareKit).
 */
describe('контраст тем (§10.1)', () => {
  for (const id of THEME_IDS) {
    const t = THEMES[id]
    it(`${id}: text на bg >= 4.5`, () => {
      expect(contrastOk(t.text, t.bg)).toBe(true)
    })
    it(`${id}: muted на bg >= 4.5`, () => {
      expect(contrastOk(t.muted, t.bg)).toBe(true)
    })
    it(`${id}: dom-акцент на bg >= 4.5`, () => {
      expect(contrastOk(t.dom, t.bg)).toBe(true)
    })
    it(`${id}: text на surface >= 4.5 (худший случай стекла)`, () => {
      expect(contrastOk(t.text, t.surface)).toBe(true)
    })
  }

  it('midnight сохраняет базовые цвета приложения (#080d16 / #e8edf7 / #57e6bf)', () => {
    const t = THEMES.midnight
    expect(t.bg).toBe('#080d16')
    expect(t.text).toBe('#e8edf7')
    expect(t.dom).toBe('#57e6bf')
    // выделение: #57e6bf на #080d16 (17.15)
    expect(contrastOk('#57e6bf', '#080d16')).toBe(true)
  })

  it('все значения токенов — hex/sRGB, без oklch и space-separated rgb (D2)', () => {
    const all = [...Object.values(THEMES), ...Object.values(SEMANTIC), ENGINEERING_ACCENTS, ROOM_ACCENTS]
    const flat = Object.values(all).flatMap((rec) => Object.values(rec))
    for (const color of flat) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('значения токенов совпадают с CSS-слоем (tokens.css)', () => {
    const css = readFileSync(fileURLToPath(new URL('../styles/tokens.css', import.meta.url)), 'utf8')
    for (const id of THEME_IDS) {
      const t = THEMES[id]
      // в CSS блоки темы содержат ключевые токены теми же значениями
      const block = new RegExp(`data-theme='${id}'\\]\\s*\\{([^}]*)\\}`, 's').exec(css)
      expect(block, `блок темы ${id} найден в tokens.css`).not.toBeNull()
      const body = block![1]
      for (const key of ['bg', 'surface', 'overlay', 'line', 'text', 'muted', 'dom', 'select']) {
        expect(body).toContain(`${key}: ${t[key as keyof typeof t]}`)
      }
    }
  })
})

describe('parseHex / luminance / contrast', () => {
  it('разбирает 3- и 6-значный hex', () => {
    expect(parseHex('#080d16')).toEqual({ r: 8, g: 13, b: 22 })
    expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255 })
  })
  it('бросает на не-hex', () => {
    expect(() => parseHex('rgb(1,2,3)')).toThrow(RangeError)
  })
  it('white/black дают 21:1', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 2)
  })
  it('identical colors дают 1:1', () => {
    expect(contrastRatio('#080d16', '#080d16')).toBeCloseTo(1, 5)
  })
  it('luminance white = 1, black = 0', () => {
    expect(luminance(parseHex('#ffffff'))).toBeCloseTo(1, 5)
    expect(luminance(parseHex('#000000'))).toBe(0)
  })
})

describe('toHexSafe (D2: hex-вариант для DOM-стилей в PDF)', () => {
  it('hex проходит как есть, нормализуя регистр и 3-значный вид', () => {
    expect(toHexSafe('#A97E4B')).toBe('#a97e4b')
    expect(toHexSafe('#fff')).toBe('#ffffff')
  })
  it('разбирает rgb с запятыми', () => {
    expect(toHexSafe('rgb(87, 230, 191)')).toBe('#57e6bf')
  })
  it('разбирает space-separated rgb и rgba (CSS Color 4)', () => {
    expect(toHexSafe('rgb(1 2 3)')).toBe('#010203')
    expect(toHexSafe('rgba(255 179 71 / 0.5)')).toBe('#ffb347')
    expect(toHexSafe('rgba(87, 230, 191, 0.25)')).toBe('#57e6bf')
  })
  it('бросает на мусоре', () => {
    expect(() => toHexSafe('oklch(0.7 0.1 200)')).toThrow(RangeError)
  })
})

describe('инженерные и комнатные акценты наследуются из кода (§5.3)', () => {
  it('инженерные цвета совпадают со значениями сцены', () => {
    expect(ENGINEERING_ACCENTS.water).toBe('#56c9d8')
    expect(ENGINEERING_ACCENTS.hot).toBe('#e18a64')
    expect(ENGINEERING_ACCENTS.drain).toBe('#8fa0b8')
    expect(ENGINEERING_ACCENTS.vent).toBe('#a4d17c')
    expect(ENGINEERING_ACCENTS.elec).toBe('#d7854c')
    expect(ENGINEERING_ACCENTS.shaft).toBe('#a777ff')
    expect(ENGINEERING_ACCENTS.glass).toBe('#43b9d1')
    expect(ENGINEERING_ACCENTS.panel).toBe('#ffac57')
    expect(ENGINEERING_ACCENTS.node).toBe('#5d8fff')
    expect(ENGINEERING_ACCENTS.heat).toBe('#ff3d8a')
  })
  it('акценты комнат — 8 различимых, все hex', () => {
    const rooms = Object.values(ROOM_ACCENTS)
    expect(rooms).toHaveLength(8)
    const unique = new Set(rooms.map((c) => c.toLowerCase()))
    expect(unique.size).toBe(8)
    for (const c of rooms) expect(c).toMatch(/^#[0-9a-f]{6}$/i)
  })
})