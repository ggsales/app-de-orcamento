import type { NextFunction, Request, Response } from 'express';

import { ACCESS_TOKEN_COOKIE } from './cookie.js';
import { verifyAccessToken } from './security.js';

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[ACCESS_TOKEN_COOKIE];

  if (typeof token !== 'string' || token.length === 0) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }

  const userId = await verifyAccessToken(token);

  if (!userId) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }

  res.locals.userId = userId;
  next();
}