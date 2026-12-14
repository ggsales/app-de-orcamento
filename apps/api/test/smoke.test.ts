import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { pool } from '../src/db/client.js';
import { env } from '../src/env.js';

describe('ambiente de testes', () => {
  afterAll(async () => {
    await pool.end();
  });

  it('usa o ambiente e o banco de testes', () => {
    expect(env.NODE_ENV).toBe('test');
    expect(new URL(env.DATABASE_URL).pathname).toMatch(/_test$/);
  });

  it('responde no /health', async () => {
    const response = await request(createApp()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('encontra as tabelas criadas pelas migrations', async () => {
    const { rows } = await pool.query("select to_regclass('public.users') as tabela");

    expect(rows[0].tabela).toBe('users');
  });
});