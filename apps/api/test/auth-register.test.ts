import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { db, pool } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { registerUser, validUser } from './auth-helpers.js';
import { resetDatabase } from './helpers.js';

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await pool.end();
});

describe('POST /auth/register', () => {
  it('cria o usuário e não devolve dados sensíveis', async () => {
    const response = await registerUser();

    expect(response.status).toBe(201);
    expect(Object.keys(response.body.user).sort()).toEqual(['email', 'id', 'name']);
    expect(response.body.user).toMatchObject({ name: validUser.name, email: validUser.email });
    expect(JSON.stringify(response.body)).not.toContain('password');
  });

  it('guarda a senha como hash Argon2id', async () => {
    await registerUser();

    const [row] = await db.select().from(users).where(eq(users.email, validUser.email));

    expect(row?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row?.passwordHash).not.toContain(validUser.password);
  });

  it('normaliza o e-mail (remove espaços e usa minúsculas)', async () => {
    const response = await registerUser({ email: '  ANA@Exemplo.COM  ' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('ana@exemplo.com');
  });

  it('recusa e-mail repetido, mesmo com maiúsculas diferentes', async () => {
    await registerUser();

    const response = await registerUser({ email: 'ANA@exemplo.com' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'E-mail já cadastrado' });
  });

  it('recusa dados inválidos e informa os campos com erro', async () => {
    const response = await registerUser({ name: '', email: 'invalido', password: '123' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Dados inválidos');
    expect(Object.keys(response.body.details).sort()).toEqual(['email', 'name', 'password']);
  });

  it('recusa senha acima do limite de 128 caracteres', async () => {
    const response = await registerUser({ password: 'a'.repeat(129) });

    expect(response.status).toBe(400);
    expect(response.body.details).toHaveProperty('password');
  });
});
