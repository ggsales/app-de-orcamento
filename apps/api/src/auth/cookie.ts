import type { CookieOptions } from 'express';

import { env } from '../env.js';

export const ACCESS_TOKEN_COOKIE = 'access_token';

export const clearAccessTokenCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

export const accessTokenCookieOptions: CookieOptions = {
  ...clearAccessTokenCookieOptions,
  maxAge: env.JWT_EXPIRES_IN_MINUTES * 60 * 1000,
};