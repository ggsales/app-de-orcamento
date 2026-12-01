import { rateLimit } from 'express-rate-limit';

import { env } from '../env.js';

// Contagem em memória, por IP. Suficiente para uma instância única.
// Com mais de uma instância seria necessário um store compartilhado (ex.: Redis).

// 10 falhas de login a cada 15 minutos. Logins bem-sucedidos não contam.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { error: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});

// 10 cadastros por hora por IP.
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { error: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});