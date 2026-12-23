/** Where the password-reset link lands, with or without a language prefix. */
const RESET_PATH = /^\/(?:[a-z]{2}\/)?reset-password\/?$/

/** Whether this browser holds a stored Supabase sign-in. */
export function hasStoredSession(storage: Pick<Storage, 'length' | 'key'> = localStorage): boolean {
  try {
    for (let i = 0; i < storage.length; i++) {
      if (/^sb-.+-auth-token$/.test(storage.key(i) ?? '')) return true
    }
  } catch { /* storage blocked: nobody is signed in here */ }
  return false
}

/**
 * Whether the sign-in tokens in an address may be used.
 *
 * Supabase signs in whoever opens a link that carries tokens. A stranger can
 * send such a link with *their own* tokens: the reader was silently moved into
 * the stranger's account, and what they entered or bought next landed there.
 * So a browser that is already signed in keeps its session. The one page where
 * a link must win is the password reset, which says what it is doing.
 *
 * A browser that is signed out still accepts a link: that is how confirming an
 * e-mail address works.
 *
 * @param url - The address that was opened
 * @param params - Its parameters, from query and fragment
 * @param signedIn - Whether a sign-in is already stored
 */
export function acceptUrlSession(url: URL, params: Record<string, string>, signedIn: boolean): boolean {
  if (!params.access_token && !params.error && !params.error_description && !params.error_code) return false
  return !signedIn || RESET_PATH.test(url.pathname)
}
