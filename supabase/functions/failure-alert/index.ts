// Mails the owner when the app reports failures, at most once an hour.
//
// Called by a Supabase Database Webhook on every INSERT into
// `public.client_failures` (Dashboard → Integrations → Database Webhooks;
// type "Supabase Edge Functions", header "Add secret key", which sends the
// project's sb_secret_ key on the `apikey` header). The request body is
// ignored: the function reads the failures since the previous alert itself,
// so one mail lists everything, including what came in during the quiet hour.
//
// Only a server key gets in: a new secret key on `apikey`, or the legacy
// service-role key as a bearer token (`_shared/server-key.ts`). Deployed with
// `--no-verify-jwt`, because the platform's JWT check rejects sb_secret_ keys.
//
// If Resend refuses the mail, the hour is handed back (last_sent_at restored)
// so the next failure tries again instead of waiting out a cooldown for a
// mail that never went.
//
// Secrets: RESEND_API_KEY, FAILURE_ALERT_TO (the owner's address, kept out of
// git; change it with `supabase secrets set`, no redeploy needed).
// Platform: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0?target=deno'
import { composeFailureAlert, type FailureRow } from '../_shared/failure-alert.ts'
import { serverKeys, hasServerKey } from '../_shared/server-key.ts'

const FROM = 'Blackjack Trainer <noreply@send.black-jack-training.com>'
const ADMIN_URL = 'https://black-jack-training.com/admin/analytics'

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const keys = serverKeys(Deno.env.get('SUPABASE_SECRET_KEYS'), serviceKey)
  if (!hasServerKey(req.headers.get('apikey'), req.headers.get('Authorization'), keys)) {
    return json({ error: 'Not authorized' }, 401)
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)
  try {
    const { data: previous, error: claimError } = await admin.rpc('claim_failure_alert', { p_cooldown_seconds: 3600 })
    if (claimError) throw new Error(`claim failed: ${claimError.message}`)
    if (previous == null) return json({ status: 'cooldown' })

    // '-infinity' the very first time: then the last 24 hours, not all history.
    const since = String(previous) === '-infinity'
      ? new Date(Date.now() - 24 * 3600 * 1000).toISOString()
      : String(previous)
    const { data: rows, error: readError } = await admin
      .from('client_failures')
      .select('occurred_at, place, message, path')
      .gt('occurred_at', since)
      .order('occurred_at', { ascending: false })
      .limit(500)
    if (readError) throw new Error(`read failed: ${readError.message}`)

    const mail = composeFailureAlert((rows ?? []) as FailureRow[], ADMIN_URL)
    if (!mail) return json({ status: 'nothing-new' })

    const key = Deno.env.get('RESEND_API_KEY')
    const to = (Deno.env.get('FAILURE_ALERT_TO') ?? '').trim()
    const res = key && to
      ? await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: FROM, to: [to], subject: mail.subject, text: mail.text }),
        })
      : null
    if (!res || !res.ok) {
      const why = res ? `Resend ${res.status}: ${await res.text()}` : !key ? 'RESEND_API_KEY missing' : 'FAILURE_ALERT_TO missing'
      console.error(`FAILURE ALERT NOT SENT (${why}): ${mail.subject}`)
      // Hand the hour back, so the next failure tries again.
      await admin.from('failure_alert_state').update({ last_sent_at: String(previous) }).eq('id', 1)
      return json({ status: 'not-sent' }, 502)
    }
    return json({ status: 'sent', failures: rows?.length ?? 0 })
  } catch (e) {
    console.error('failure-alert failed', e)
    return json({ error: 'Internal error' }, 500)
  }
})
