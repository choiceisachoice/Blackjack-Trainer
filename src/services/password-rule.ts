/**
 * The shortest password a new account, or a reset, accepts.
 *
 * Signing in keeps the old limit of six: accounts from before must still get
 * in with the password they have.
 */
export const NEW_PASSWORD_MIN = 8
/** The shortest password an existing account can have. */
export const EXISTING_PASSWORD_MIN = 6
