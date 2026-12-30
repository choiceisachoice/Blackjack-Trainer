import type { ChartAction } from './chart-primitives'

/** The actions' names, as translation keys. */
export const ACTION_LABEL_KEY: Record<ChartAction, string> = {
  H: 'chart.action.H',
  S: 'chart.action.S',
  D: 'chart.action.D',
  SP: 'chart.action.SP',
  SU: 'chart.action.SU',
}

/** What each action means, in one sentence, as translation keys. */
export const ACTION_EXPLAIN_KEY: Record<ChartAction, string> = {
  H: 'chart.explain.H',
  S: 'chart.explain.S',
  D: 'chart.explain.D',
  SP: 'chart.explain.SP',
  SU: 'chart.explain.SU',
}
