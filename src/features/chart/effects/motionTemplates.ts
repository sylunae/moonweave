import type { notePropertiesCopy } from '@/config/app'
import type { NoteAnimation } from './noteAnimation'

type Label = keyof typeof notePropertiesCopy
type Range = { first: number; last: number }
type Field = { name: Label; initial: number } | { name: Label; options: readonly Label[] }
type Parameters = Record<string, string>

// Template parameters use displayed beats. Only ordinary zero-based keys enter the chart.
export interface MotionTemplate {
  name: Label
  help: Label
  fields(range: Range): Field[]
  generate(values: Parameters, range: Range): { error: Label } | { keys: NoteAnimation['keys'] }
}

export const rewindTemplate: MotionTemplate = {
  name: 'rewind',
  help: 'rewindHelp',
  fields: ({ first, last }) => [
    { name: 'rewindStart', initial: first - 16 },
    { name: 'rewindTurn', initial: first - 4 },
    { name: 'syncBeat', initial: first },
    { name: 'sourceBeat', initial: last },
    { name: 'reverseCurve', options: ['easeOut', 'smooth'] },
    { name: 'returnCurve', options: ['easeIn', 'cubicIn'] },
  ],
  generate(values, { first }) {
    const [start, turn, sync, source] = ['rewindStart', 'rewindTurn', 'syncBeat', 'sourceBeat']
      .map(name => values[name]?.trim() ? Number(values[name]) : NaN)
    const { reverseCurve, returnCurve } = values
    if (![start, turn, sync, source].every(Number.isFinite)
      || (reverseCurve !== 'easeOut' && reverseCurve !== 'smooth')
      || (returnCurve !== 'easeIn' && returnCurve !== 'cubicIn')) return { error: 'invalidNumber' }
    if (!(start < turn && turn < sync && sync <= first)) return { error: 'rewindOrder' }
    // For t^n, the final slope is n. Scale the distance to rejoin chart time at 1x.
    const pivot = sync - (sync - turn) / (returnCurve === 'easeIn' ? 2 : 3)
    if (!(source > pivot)) return { error: 'rewindSource' }
    return { keys: { visualBeat: [
      { at: start - 1, value: source - 1, curve: reverseCurve },
      { at: turn - 1, value: pivot - 1, curve: returnCurve },
      { at: sync - 1, value: sync - 1, curve: 'linear' },
    ] } }
  },
}

export const motionTemplates: (MotionTemplate | { name: 'quantize' })[] = [rewindTemplate, { name: 'quantize' }]
