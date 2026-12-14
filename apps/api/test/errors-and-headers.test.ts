import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { env } from '../src/env.js';
import { errorHandler } from '../src/middleware/error-handler.js';

const app = createApp();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rotas inexistentes e requisições inválidas', () => {
  it('responde 404 em JSON para rota inexistente', async () => {
    const response = await request(app).get('/rota-que-nao-existe');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Rota não encontrada' });
  });

  it('responde 400 para JSON malformado sem expor detalhes do parser', async () => {
    const response = await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Requisição inválida' });
  });

  it('responde 413 para corpo acima do limite', async () => {
    const response = await request(app)
      .post('/auth/register')
      .send({ name: 'a'.repeat(20000) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: 'Corpo da requisição grande demais' });
  });
});

describe('erros inesperados', () => {
  it('responde 500 genérico, sem vazar a mensagem interna, e registra o erro no servidor', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const failingApp = express();
    failingApp.get('/boom', () => {
      throw new Error('falha interna com dados sensíveis');
    });
    failingApp.use(errorHandler);

    const response = await request(failingApp).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Erro interno do servidor' });
    expect(JSON.stringify(response.body)).not.toContain('sensíveis');
    expect(errorSpy).toHaveBeenCalledOnce();
  });
});

describe('cabeçalhos de segurança e CORS', () => {
  it('aplica os cabeçalhos do helmet e esconde a tecnologia do servidor', async () => {
    const response = await request(app).get('/health');

    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeDefined();
  });

  it('libera o CORS com credenciais para a origem configurada', async () => {
    const response = await request(app).get('/health').set('Origin', env.CORS_ORIGIN);

    expect(response.headers['access-control-allow-origin']).toBe(env.CORS_ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });
});
