import { defaultThemePalettes, themeCssVariables } from '@/app/theme'

export function playtestColors(canvas: HTMLCanvasElement) {
  const style = getComputedStyle(canvas)
  return (key: 'playNoteCyan' | 'playNotePurple' | 'redZone') => {
    const token = style.getPropertyValue(themeCssVariables[key]).trim()
    const color = Number.parseInt((/^#[0-9a-f]{6}$/i.test(token) ? token : defaultThemePalettes.dark[key]).slice(1), 16)
    return [(color >> 16 & 255) / 255, (color >> 8 & 255) / 255, (color & 255) / 255, 1]
  }
}
