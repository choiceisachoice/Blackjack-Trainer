/**
 * The owner's alert e-mail for client failures: what it says.
 *
 * Pure, so the wording and the grouping are tested without Deno, Resend or a
 * database. `failure-alert/index.ts` is the wiring.
 */

/** One row of `client_failures`, as far as the alert needs it. */
export interface FailureRow {
  occurred_at: string
  place: string
  message: string
  path: string | null
}

/** Plain words for the places `logFailure` reports from. */
const PLACE_LABEL: Record<string, string> = {
  'checkout': 'Kasse (Go Pro) fehlgeschlagen',
  'checkout-landing': 'Kasse nach der Anmeldung fehlgeschlagen',
  'billing-portal': 'Kundenportal (Kündigen/Ändern) fehlgeschlagen',
  'data-export': 'Datenexport fehlgeschlagen',
  'data-reset': 'Daten zurücksetzen fehlgeschlagen',
  'profile-avatar': 'Profilbild speichern fehlgeschlagen',
  'profile-name': 'Namen speichern fehlgeschlagen',
}

/** Places where a failure can cost a sale or block a cancellation. */
const MONEY_PLACES = new Set(['checkout', 'checkout-landing', 'billing-portal'])

/** A label for a place, falling back to the raw name for one not listed. */
export function placeLabel(place: string): string {
  return PLACE_LABEL[place] ?? place
}

/**
 * Subject and text of the alert, or null when there is nothing to report.
 *
 * Grouped by place, money places first, each with its count and its latest
 * message and page, then the full list (at most 30 lines).
 */
export function composeFailureAlert(rows: FailureRow[], adminUrl: string): { subject: string; text: string } | null {
  if (rows.length === 0) return null
  const byPlace = new Map<string, FailureRow[]>()
  for (const r of [...rows].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))) {
    byPlace.set(r.place, [...(byPlace.get(r.place) ?? []), r])
  }
  const places = [...byPlace.keys()].sort((a, b) =>
    Number(MONEY_PLACES.has(b)) - Number(MONEY_PLACES.has(a)) || byPlace.get(b)!.length - byPlace.get(a)!.length)

  const top = places[0]
  const subject = `Blackjack Trainer: ${placeLabel(top)} (${byPlace.get(top)!.length}×)`
    + (places.length > 1 ? ` und ${rows.length - byPlace.get(top)!.length} weitere` : '')

  const summary = places.map(p => {
    const list = byPlace.get(p)!
    const latest = list[0]
    return `• ${placeLabel(p)}: ${list.length}×\n  zuletzt ${latest.occurred_at} auf ${latest.path ?? '—'}\n  ${latest.message}`
  }).join('\n\n')

  const lines = rows
    .slice()
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, 30)
    .map(r => `${r.occurred_at}  ${r.place}  ${r.path ?? '—'}  ${r.message}`)

  const text = [
    `Auf black-jack-training.com sind Fehler gemeldet worden (${rows.length} seit der letzten Meldung).`,
    '',
    summary,
    '',
    `Alle Einträge: ${adminUrl}`,
    '',
    'Liste (neueste zuerst, höchstens 30):',
    ...lines,
    '',
    'Diese Mail kommt höchstens einmal pro Stunde. Fehler aus der Zwischenzeit stehen in der nächsten.',
  ].join('\n')
  return { subject, text }
}
