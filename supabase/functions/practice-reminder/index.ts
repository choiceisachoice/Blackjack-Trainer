// Mails the people who switched on practice reminders and have stopped
// practising, once a day.
//
// Two callers:
// - Supabase Cron, once a day (Dashboard → Integrations → Cron, type "Supabase
//   Edge Function", with the project's secret key on the `apikey` header):
//   sends what `claim_practice_reminders` says is due.
// - A mail program's own "unsubscribe" button: `POST ?stop=<token>`, no key
//   (RFC 8058). The link in the text goes to a page of the site instead.
//
// Deployed with `--no-verify-jwt`: neither caller has a user's JWT. The daily
// run therefore checks the server key itself (`_shared/server-key.ts`).
//
// Secrets: RESEND_API_KEY.
// Platform: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_SECRET_KEYS.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0?target=deno'
import { composeReminder, shouldRetry, stopTokenFrom, unsubscribeHeaders, type DueReminder } from '../_shared/practice-reminder.ts'
import { serverKeys, hasServerKey } from '../_shared/server-key.ts'

const FROM = 'Blackjack Trainer <noreply@send.black-jack-training.com>'
const REPLY_TO = 'info@impact-consult.ch'
/** A day's reminders. Resend's free plan allows 100 mails a day, shared with the withdrawal receipts. */
const PER_RUN = 50

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, serviceKey)

  try {
    if (new URL(req.url).searchParams.has('stop')) {
      const token = stopTokenFrom(req.url)
      if (token) {
        const { error } = await admin.rpc('stop_practice_reminder', { p_token: token })
        if (error) throw new Error(`stop failed: ${error.message}`)
      }
      // The same answer for an unknown token: it tells a guesser nothing.
      return json({ status: 'ok' })
    }

    const keys = serverKeys(Deno.env.get('SUPABASE_SECRET_KEYS'), serviceKey)
    if (!hasServerKey(req.headers.get('apikey'), req.headers.get('Authorization'), keys)) {
      return json({ error: 'Not authorized' }, 401)
    }
    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) {
      // Before claiming anything: nobody is marked as mailed for nothing.
      console.error('PRACTICE REMINDERS NOT SENT (RESEND_API_KEY missing)')
      return json({ status: 'not-configured' }, 500)
    }

    const { data, error } = await admin.rpc('claim_practice_reminders', { p_limit: PER_RUN })
    if (error) throw new Error(`claim failed: ${error.message}`)
    const due = (data ?? []) as DueReminder[]

    let sent = 0
    for (const d of due) {
      const mail = composeReminder(d)
      let status: number | null = null
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: FROM, to: [d.email], reply_to: [REPLY_TO], subject: mail.subject, text: mail.text,
            headers: unsubscribeHeaders(`${url}/functions/v1/practice-reminder`, d.token),
          }),
        })
        if (res.ok) {
          sent += 1
          continue
        }
        status = res.status
        // The user id, never the address: the log is read by more people than the table.
        console.error(`PRACTICE REMINDER NOT SENT (Resend ${res.status}) to user ${d.user_id}`)
      } catch (e) {
        console.error(`PRACTICE REMINDER NOT SENT (network) to user ${d.user_id}`, e)
      }
      if (shouldRetry(status)) {
        const { error: backError } = await admin
          .from('practice_reminders')
          .update({ last_sent_at: d.previous_sent_at, last_stage: d.previous_stage })
          .eq('user_id', d.user_id)
        if (backError) console.error(`could not hand back the reminder of user ${d.user_id}: ${backError.message}`)
      }
    }
    return json({ status: 'done', due: due.length, sent })
  } catch (e) {
    console.error('practice-reminder failed', e)
    return json({ error: 'Internal error' }, 500)
  }
})
