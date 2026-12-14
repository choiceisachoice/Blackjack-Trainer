import { useTranslation } from 'react-i18next'
import { ILLUSTRIOUS_18_ROWS, FAB_4_ROWS, H17_CHANGES, type DeviationRow } from '../../services/deviation-table'
import { actionLabelKey, formatTC } from '../strategy-chart/chart-primitives'

/**
 * The Illustrious 18 and the Fab 4 as tables, generated from the engine.
 *
 * "Illustrious 18 chart" is the most searched phrase in this whole field, and
 * until now the app had the numbers only inside the flashcards, behind the
 * login. Here they are as plain table markup a crawler can read — and because
 * they come from the same list the casino table grades against, the page can
 * never promise an index the trainer does not enforce.
 */
export function DeviationTables() {
  const { t } = useTranslation()
  return (
    <div className="space-y-6" data-testid="deviation-tables">
      <Table title={t('learn.table.i18Title')} rows={ILLUSTRIOUS_18_ROWS} testId="table-i18" />
      <Table title={t('learn.table.fab4Title')} rows={FAB_4_ROWS} testId="table-fab4" />
      <H17Table />
      <p className="text-xs text-content/45">{t('learn.table.note')}</p>
    </div>
  )
}

/**
 * The five columns, as shares of the table's width from `sm` up. Both tables
 * take the same list, so the two grids stand on the same lines; left to size
 * themselves by their content, no column of one met a column of the other.
 * On a phone the play column, which there carries the second line too, asks
 * for 44% in both tables; the rest stay sized by their content.
 */
const COLUMN_WIDTHS = ['sm:w-[18%]', 'sm:w-[19%]', 'sm:w-[23%]', 'sm:w-[23%] max-sm:w-[44%]', 'sm:w-[17%]'] as const

/** Cell padding: tighter on a phone, where every pixel of the 356 counts. */
const PAD = 'px-2.5 sm:px-4 py-2'

/** The rules as the felt and the chart name them, the same in every language. */
const RULE = { h17: 'H17', s17: 'S17' } as const

/** The four hands with another index where the dealer hits soft 17, both numbers side by side. */
function H17Table() {
  const { t } = useTranslation()
  return (
    <div className="overflow-x-auto rounded-xl border border-contrast/10" data-testid="table-h17">
      <table className="w-full text-sm sm:table-fixed">
        <colgroup>{COLUMN_WIDTHS.map((w, i) => <col key={i} className={w.split(' ')[0]} />)}</colgroup>
        <caption className={`text-left ${PAD} pt-3 font-semibold text-content`}>{t('learn.table.h17Title')}</caption>
        <thead>
          <tr className="text-xs uppercase tracking-wide text-content/45 align-bottom">
            <th scope="col" className={`text-left font-semibold ${PAD}`}>{t('learn.table.hand')}</th>
            <th scope="col" className={`text-left font-semibold ${PAD}`}>{t('learn.table.dealer')}</th>
            <th scope="col" className={`text-right font-semibold ${PAD}`}>{RULE.h17}</th>
            <th scope="col" className={`text-left font-semibold ${PAD}`}>{t('learn.table.play')}</th>
            <th scope="col" className={`text-right font-semibold ${PAD}`}>{RULE.s17}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-contrast/8">
          {H17_CHANGES.map(row => (
            <tr key={`${row.hand}|${row.dealer}`}>
              <td className={`${PAD} font-medium text-content tabular-nums`}>{row.hand}</td>
              <td className={`${PAD} text-content/80 tabular-nums`}>{row.dealer}</td>
              <td className={`${PAD} text-right text-gold font-semibold tabular-nums`}>{formatTC(row.h17Index)}</td>
              <td className={`${PAD} text-content`}>
                {t(actionLabelKey(row.above))}
                <span className="block text-xs text-content/55">{t('chart.belowThat', { action: t(actionLabelKey(row.below)) })}</span>
              </td>
              <td className={`${PAD} text-right text-content/60 tabular-nums`}>{formatTC(row.index)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Table({ title, rows, testId }: { title: string; rows: readonly DeviationRow[]; testId: string }) {
  const { t } = useTranslation()
  const action = (name: string) => (name === 'Insurance' ? t('learn.table.insurance') : t(actionLabelKey(name)))
  /**
   * The play below the index. For insurance that is "no insurance": the
   * engine's entry falls back to Hit because a deviation needs two actions,
   * but declining the side bet says nothing about how the hand is played.
   */
  const below = (row: DeviationRow) => (row.anyHand ? t('learn.table.noInsurance') : action(row.below))
  return (
    <div className="overflow-x-auto rounded-xl border border-contrast/10" data-testid={testId}>
      <table className="w-full text-sm sm:table-fixed">
        <colgroup>
          {COLUMN_WIDTHS.map((w, i) => (
            <col key={i} className={`${w} ${i === 4 ? 'max-sm:hidden' : ''}`} />
          ))}
        </colgroup>
        <caption className={`text-left ${PAD} pt-3 font-semibold text-content`}>{title}</caption>
        <thead>
          <tr className="text-xs uppercase tracking-wide text-content/45 align-bottom">
            <th scope="col" className={`text-left font-semibold ${PAD}`}>{t('learn.table.hand')}</th>
            <th scope="col" className={`text-left font-semibold ${PAD}`}>{t('learn.table.dealer')}</th>
            <th scope="col" className={`text-right font-semibold ${PAD}`}>{t('learn.table.index')}</th>
            <th scope="col" className={`text-left font-semibold ${PAD}`}>{t('learn.table.play')}</th>
            <th scope="col" className={`text-left font-semibold ${PAD} max-sm:hidden`}>{t('learn.table.otherwise')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-contrast/8">
          {rows.map(row => (
            <tr key={`${row.hand}|${row.dealer}`}>
              {/* A hand stays on one line ("10-10" used to break after the hyphen);
                  "any hand" is words and may wrap, or it pushes the phone's table wide. */}
              <td className={`${PAD} font-medium text-content tabular-nums ${row.anyHand ? '' : 'whitespace-nowrap'}`}>{row.anyHand ? t('learn.table.any') : row.hand.replace(',', '-')}</td>
              <td className={`${PAD} text-content/80 tabular-nums`}>{row.dealer}</td>
              <td className={`${PAD} text-right text-gold font-semibold tabular-nums`}>{formatTC(row.index)}</td>
              <td className={`${PAD} text-content`}>
                {action(row.above)}
                {/* On a phone the fifth column was 100px off the screen with
                    nothing to say it existed. There it is the second line of
                    this cell; from `sm` up it is the column it was. */}
                <span className="block sm:hidden text-xs text-content/55" data-testid="below-inline">
                  {t('chart.belowThat', { action: below(row) })}
                </span>
              </td>
              <td className={`${PAD} text-content/60 max-sm:hidden`}>{below(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
