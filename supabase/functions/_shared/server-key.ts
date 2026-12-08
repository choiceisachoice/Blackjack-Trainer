/**
 * Is this request from inside the project (a Database Webhook, pg_cron, an
 * operator), i.e. does it carry one of the project's server keys?
 *
 * Two key formats exist and both are accepted:
 * - the new secret keys (`sb_secret_…`), sent by the dashboard's "Add secret
 *   key" on the `apikey` header; the runtime lists them as a JSON object in
 *   `SUPABASE_SECRET_KEYS`;
 * - the legacy `service_role` JWT, sent as `Authorization: Bearer …`, in
 *   `SUPABASE_SERVICE_ROLE_KEY`.
 *
 * Pure: the caller passes the headers and the environment values, so this is
 * tested without Deno.
 */

/** Every server key the project knows, from the two environment values. */
export function serverKeys(secretKeysJson: string | undefined, serviceRoleKey: string | undefined): string[] {
  const keys: string[] = []
  if (secretKeysJson) {
    try {
      const parsed: unknown = JSON.parse(secretKeysJson)
      if (parsed && typeof parsed === 'object') {
        for (const v of Object.values(parsed as Record<string, unknown>)) {
          if (typeof v === 'string' && v.length > 0) keys.push(v)
        }
      }
    } catch {
      // A malformed value is no key at all.
    }
  }
  if (serviceRoleKey) keys.push(serviceRoleKey)
  return keys
}

/** Compares two strings in time independent of where they first differ. */
function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * True when the `apikey` header or the bearer token equals one of `keys`.
 * An empty key list lets nobody in.
 */
export function hasServerKey(apikey: string | null, authorization: string | null, keys: string[]): boolean {
  const offered = [apikey ?? '', (authorization ?? '').replace(/^Bearer\s+/i, '')]
    .map(s => s.trim())
    .filter(s => s.length > 0)
  return offered.some(o => keys.some(k => sameString(o, k)))
}
