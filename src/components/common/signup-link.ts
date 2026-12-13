/**
 * Where every "Start free" goes: the sign-up side of `/login`. A query, not
 * only router state, so the link already says so in the prerendered HTML,
 * before the script has arrived (`LoginPage` reads `?mode=signup`).
 */
export const SIGNUP_LINK = { pathname: '/login', search: '?mode=signup' } as const
