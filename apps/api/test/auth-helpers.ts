import request from 'supertest';

import { createApp } from '../src/app.js';

export const app = createApp();

export const validUser = {
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  password: 'senha-segura-123',
};

export function registerUser(overrides: Partial<typeof validUser> = {}) {
  return request(app)
    .post('/auth/register')
    .send({ ...validUser, ...overrides });
}

// Lê os cabeçalhos Set-Cookie da resposta (o Supertest os entrega como lista).
export function getSetCookies(response: { headers: unknown }): string[] {
  const header = (response.headers as Record<string, unknown>)['set-cookie'];

  return Array.isArray(header) ? (header as string[]) : [];
}

// Cadastra e loga o usuário de exemplo. O agent guarda o cookie para as próximas chamadas.
export async function loginAsValidUser() {
  await registerUser();

  const agent = request.agent(app);
  const response = await agent
    .post('/auth/login')
    .send({ email: validUser.email, password: validUser.password });

  return { agent, response };
}
