import { eq } from 'drizzle-orm';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { db, pool } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { env } from '../src/env.js';
import { app, getSetCookies, loginAsValidUser, registerUser, validUser } from './auth-helpers.js';
import { resetDatabase } from './helpers.js';

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await pool.end();
});

describe('GET /auth/me', () => {
  it('devolve o usuário logado', async () => {
    const { agent } = await loginAsValidUser();

    const response = await agent.get('/auth/me');

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ name: validUser.name, email: validUser.email });
  });

  it('recusa quem não está logado', async () => {
    const response = await request(app).get('/auth/me');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Não autenticado' });
  });

  it('recusa token falsificado', async () => {
    const response = await request(app).get('/auth/me').set('Cookie', 'access_token=token-falso');

    expect(response.status).toBe(401);
  });

  it('recusa token assinado com outra chave', async () => {
    const registered = await registerUser();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(registered.body.user.id)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('outra-chave-completamente-diferente-12345'));

    const response = await request(app).get('/auth/me').set('Cookie', `access_token=${token}`);

    expect(response.status).toBe(401);
  });

  it('recusa token expirado', async () => {
    const registered = await registerUser();
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(registered.body.user.id)
      .setIssuedAt(now - 120)
      .setExpirationTime(now - 60)
      .sign(new TextEncoder().encode(env.JWT_SECRET));

    const response = await request(app).get('/auth/me').set('Cookie', `access_token=${token}`);

    expect(response.status).toBe(401);
  });

  it('recusa token válido de um usuário que não existe mais', async () => {
    const { agent } = await loginAsValidUser();

    await db.delete(users).where(eq(users.email, validUser.email));
    const response = await agent.get('/auth/me');

    expect(response.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('apaga o cookie e encerra o acesso', async () => {
    const { agent } = await loginAsValidUser();

    const logout = await agent.post('/auth/logout');
    const me = await agent.get('/auth/me');

    expect(logout.status).toBe(204);
    expect(getSetCookies(logout)[0]).toContain('access_token=;');
    expect(me.status).toBe(401);
  });
});
