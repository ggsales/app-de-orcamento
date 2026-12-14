import { SignJWT, decodeJwt, decodeProtectedHeader } from 'jose';
import { describe, expect, it } from 'vitest';

import {
  hashPassword,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../src/auth/security.js';
import { env } from '../src/env.js';

const secret = new TextEncoder().encode(env.JWT_SECRET);
const userId = '3f1b6f0e-8c2a-4a39-9d57-1c0f4e8a7b21';
const password = 'senha-segura-123';

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('hashPassword e verifyPassword', () => {
  it('gera hash Argon2id com os parâmetros definidos e sal diferente a cada chamada', async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);

    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).toContain('m=19456,t=2,p=1');
    expect(first).not.toContain(password);
    expect(first).not.toBe(second);
  });

  it('confere a senha correta e recusa a errada', async () => {
    const hash = await hashPassword(password);

    expect(await verifyPassword(hash, password)).toBe(true);
    expect(await verifyPassword(hash, 'senha-errada-123')).toBe(false);
  });

  it('devolve false para um hash inválido, sem lançar erro', async () => {
    expect(await verifyPassword('isto-nao-e-um-hash', password)).toBe(false);
  });
});

describe('signAccessToken e verifyAccessToken', () => {
  it('emite token HS256 com o id do usuário e a validade configurada', async () => {
    const token = await signAccessToken(userId);
    const header = decodeProtectedHeader(token);
    const payload = decodeJwt(token);

    expect(header.alg).toBe('HS256');
    expect(payload.sub).toBe(userId);
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(env.JWT_EXPIRES_IN_MINUTES * 60);
  });

  it('verifica um token válido e devolve o id do usuário', async () => {
    const token = await signAccessToken(userId);

    expect(await verifyAccessToken(token)).toBe(userId);
  });

  it('recusa texto que não é um token', async () => {
    expect(await verifyAccessToken('token-falso')).toBeNull();
    expect(await verifyAccessToken('')).toBeNull();
  });

  it('recusa token assinado com outra chave', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('outra-chave-completamente-diferente-12345'));

    expect(await verifyAccessToken(token)).toBeNull();
  });

  it('recusa token expirado', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(now - 120)
      .setExpirationTime(now - 60)
      .sign(secret);

    expect(await verifyAccessToken(token)).toBeNull();
  });

  it('recusa token sem assinatura (alg none)', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: userId, exp })}.`;

    expect(await verifyAccessToken(token)).toBeNull();
  });

  it('recusa token assinado com outro algoritmo, mesmo usando a chave correta', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS512' })
      .setSubject(userId)
      .setExpirationTime('1h')
      .sign(secret);

    expect(await verifyAccessToken(token)).toBeNull();
  });

  it('recusa token válido que não identifica nenhum usuário', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('1h')
      .sign(secret);

    expect(await verifyAccessToken(token)).toBeNull();
  });
});
