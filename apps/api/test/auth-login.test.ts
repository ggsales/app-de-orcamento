import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verifyAccessToken } from '../src/auth/security.js';
import { pool } from '../src/db/client.js';
import { env } from '../src/env.js';
import { app, getSetCookies, loginAsValidUser, registerUser, validUser } from './auth-helpers.js';
import { resetDatabase } from './helpers.js';

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await pool.end();
});

describe('POST /auth/login', () => {
  it('autentica e entrega o token em cookie httpOnly', async () => {
    const { response } = await loginAsValidUser();
    const [cookie] = getSetCookies(response);

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ name: validUser.name, email: validUser.email });
    expect(cookie).toContain('access_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain(`Max-Age=${env.JWT_EXPIRES_IN_MINUTES * 60}`);
    expect(cookie).not.toContain('Secure');
  });

  it('emite um token válido para o usuário que logou', async () => {
    const { response } = await loginAsValidUser();
    const [cookie] = getSetCookies(response);
    const token = cookie?.split(';')[0]?.slice('access_token='.length) ?? '';

    expect(await verifyAccessToken(token)).toBe(response.body.user.id);
  });

  it('aceita o e-mail com maiúsculas diferentes', async () => {
    await registerUser();

    const response = await request(app)
      .post('/auth/login')
      .send({ email: 'ANA@EXEMPLO.COM', password: validUser.password });

    expect(response.status).toBe(200);
  });

  it('usa a mesma resposta para senha errada e e-mail inexistente', async () => {
    await registerUser();

    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email: validUser.email, password: 'senha-errada-123' });
    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'nao.existe@exemplo.com', password: validUser.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(getSetCookies(wrongPassword)).toHaveLength(0);
    expect(getSetCookies(unknownEmail)).toHaveLength(0);
  });

  it('recusa dados inválidos', async () => {
    const response = await request(app).post('/auth/login').send({ email: 'invalido', password: '' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Dados inválidos');
  });
});
