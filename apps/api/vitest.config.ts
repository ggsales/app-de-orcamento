import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

function loadTestEnv() {
  let content: string;

  try {
    content = readFileSync(new URL('./.env.test', import.meta.url), 'utf8');
  } catch {
    throw new Error('Arquivo apps/api/.env.test não encontrado.');
  }

  const testEnv = parseEnv(content);
  const databaseName = testEnv.DATABASE_URL ? new URL(testEnv.DATABASE_URL).pathname.slice(1) : '';

  // Trava de segurança: os testes apagam dados, então só rodam em banco terminado em _test.
  if (!databaseName.endsWith('_test')) {
    throw new Error('DATABASE_URL de apps/api/.env.test deve apontar para um banco terminado em _test.');
  }

  return testEnv;
}

const testEnv = loadTestEnv();

// O globalSetup roda no processo principal, então as variáveis precisam estar aqui também.
Object.assign(process.env, testEnv);

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    env: testEnv,
    // Todos os arquivos compartilham o mesmo banco, então rodam um por vez.
    fileParallelism: false,
  },
});