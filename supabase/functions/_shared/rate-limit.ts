/**
 * Per-account rate limits for the functions that call Stripe or send mail.
 *
 * The counting is in the database (`consume_rate_limit`, migration
 * 20261203120000); the limits are here, next to the code they protect.
 *
 * **Fails open.** A database error, or the migration not yet applied
 * (PGRST202), lets the call through with a loud log line. A limiter that
 * refuses a paying customer because it is itself broken would do more harm
 * than the loop it guards against.
 */

/** Calls allowed per window, per account. Generous: a person never meets them. */
export const RATE_LIMITS = {
  checkout: { max: 10, windowSeconds: 600 },
  portal: { max: 20, windowSeconds: 600 },
  subscription: { max: 60, windowSeconds: 600 },
  withdraw: { max: 5, windowSeconds: 3600 },
} as const

/** Which function is asking. */
export type RateBucket = keyof typeof RATE_LIMITS

/** The one RPC this needs, narrowed so a test can stand in for supabase-js. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>
}

/**
 * Count this call; true when the account is over its limit and the function
 * should answer 429.
 *
 * @param admin a service-role client (only `service_role` may call the RPC)
 */
export async function isRateLimited(admin: RpcClient, userId: string, bucket: RateBucket): Promise<boolean> {
  const { max, windowSeconds } = RATE_LIMITS[bucket]
  try {
    const { data, error } = await admin.rpc('consume_rate_limit', {
      p_user: userId, p_bucket: bucket, p_max: max, p_window_seconds: windowSeconds,
    })
    if (error) {
      console.error(`rate limit check failed (${bucket}), letting the call through: ${error.code ?? ''} ${error.message}`)
      return false
    }
    return data === false
  } catch (e) {
    console.error(`rate limit check threw (${bucket}), letting the call through`, e)
    return false
  }
}

/** The body of a 429, the same for every function. */
export const RATE_LIMITED_BODY = { error: 'Too many requests' }
