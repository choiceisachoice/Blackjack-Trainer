/**
 * One box for every field of the sign-in and reset forms (`PasswordInput`
 * uses it too and only adds room for its eye): the e-mail box used to be the
 * base `Input` (8px corners, 42px tall) above a password box with 12px
 * corners and 46px.
 *
 * `max-sm:text-base` is 16px on a phone — below that iOS Safari zooms the
 * page when the field takes the focus, and the visitor has to pinch out to
 * find the button. Scoped to these forms: the shared `Input` also sits in
 * narrow fixed-width fields inside the app, where 16px could clip a value.
 */
export const AUTH_FIELD = 'w-full rounded-xl px-3.5 py-2.5 max-sm:text-base'
