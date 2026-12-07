export const AUTH_COOKIE_NAME = 'spendwise_auth'
export const AUTH_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000

export function getAuthCookieOptions() {
  const production = process.env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? 'none' : 'lax',
    path: '/',
  }
}
