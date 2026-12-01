import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import {
  ACCESS_TOKEN_COOKIE,
  accessTokenCookieOptions,
  clearAccessTokenCookieOptions,
} from './cookie.js';
import { requireAuth } from './middleware.js';
import { loginSchema, registerSchema } from './schemas.js';
import { hashPassword, signAccessToken, verifyPassword } from './security.js';

export const authRouter = Router();

// Código do Postgres para violação de unique (e-mail já cadastrado).
const UNIQUE_VIOLATION = '23505';

// O driver pode lançar o erro direto ou embrulhado em outro (campo cause).
function isUniqueViolation(error: unknown): boolean {
  const candidates = [error, error instanceof Error ? error.cause : undefined];

  return candidates.some(
    (candidate) =>
      typeof candidate === 'object' &&
      candidate !== null &&
      'code' in candidate &&
      candidate.code === UNIQUE_VIOLATION,
  );
}

// Hash descartável, criado sob demanda. Usado no login quando o e-mail não existe.
let dummyHashPromise: Promise<string> | undefined;

function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword('senha-descartavel');
  return dummyHashPromise;
}

authRouter.post('/register', async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: z.flattenError(parsed.error).fieldErrors,
    });
    return;
  }

  const { name, email, password } = parsed.data;

  try {
    const passwordHash = await hashPassword(password);

    const [user] = await db
      .insert(users)
      .values({ name, email, passwordHash })
      .returning({ id: users.id, name: users.name, email: users.email });

    res.status(201).json({ user });
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'E-mail já cadastrado' });
      return;
    }

    next(error);
  }
});

authRouter.post('/login', async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: z.flattenError(parsed.error).fieldErrors,
    });
    return;
  }

  const { email, password } = parsed.data;

  try {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    // Quando o usuário não existe, a senha é conferida contra um hash fictício
    // para que o tempo de resposta não revele quais e-mails têm conta.
    const passwordHash = user?.passwordHash ?? (await getDummyHash());
    const validPassword = await verifyPassword(passwordHash, password);

    if (!user || !validPassword) {
      res.status(401).json({ error: 'E-mail ou senha inválidos' });
      return;
    }

    const token = await signAccessToken(user.id);

    res.cookie(ACCESS_TOKEN_COOKIE, token, accessTokenCookieOptions);
    res.status(200).json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, async (_req, res, next) => {
  try {
    const userId = res.locals.userId as string;

    const [user] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    // Token válido de um usuário que não existe mais.
    if (!user) {
      res.clearCookie(ACCESS_TOKEN_COOKIE, clearAccessTokenCookieOptions);
      res.status(401).json({ error: 'Não autenticado' });
      return;
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, clearAccessTokenCookieOptions);
  res.sendStatus(204);
});