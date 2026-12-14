import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';

import { loginSchema, registerSchema } from '../src/auth/schemas.js';

const validRegister = {
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  password: 'senha-segura-123',
};

// Lista os campos que o schema recusou, sem repetição.
function errorFields(schema: ZodType, input: unknown): string[] {
  const result = schema.safeParse(input);

  return result.success ? [] : [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
}

describe('registerSchema', () => {
  it('aceita dados válidos e normaliza nome e e-mail', () => {
    const result = registerSchema.safeParse({
      name: '  Ana Souza  ',
      email: '  ANA@Exemplo.COM  ',
      password: 'senha-segura-123',
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual(validRegister);
  });

  it('recusa nome vazio ou só com espaços', () => {
    expect(errorFields(registerSchema, { ...validRegister, name: '' })).toEqual(['name']);
    expect(errorFields(registerSchema, { ...validRegister, name: '   ' })).toEqual(['name']);
  });

  it('respeita o limite de 120 caracteres do nome', () => {
    expect(registerSchema.safeParse({ ...validRegister, name: 'a'.repeat(120) }).success).toBe(true);
    expect(errorFields(registerSchema, { ...validRegister, name: 'a'.repeat(121) })).toEqual(['name']);
  });

  it('recusa e-mails inválidos', () => {
    for (const email of ['invalido', 'ana@', '@exemplo.com', 'ana exemplo@x.com']) {
      expect(errorFields(registerSchema, { ...validRegister, email })).toEqual(['email']);
    }
  });

  it('recusa e-mail acima de 255 caracteres', () => {
    const email = `${'a'.repeat(250)}@x.com`;

    expect(errorFields(registerSchema, { ...validRegister, email })).toEqual(['email']);
  });

  it('respeita os limites da senha (8 a 128 caracteres)', () => {
    expect(errorFields(registerSchema, { ...validRegister, password: 'a'.repeat(7) })).toEqual(['password']);
    expect(registerSchema.safeParse({ ...validRegister, password: 'a'.repeat(8) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...validRegister, password: 'a'.repeat(128) }).success).toBe(true);
    expect(errorFields(registerSchema, { ...validRegister, password: 'a'.repeat(129) })).toEqual(['password']);
  });

  it('devolve a mensagem de erro em português', () => {
    const result = registerSchema.safeParse({ ...validRegister, password: '123' });

    expect(result.error?.issues[0]?.message).toBe('Senha deve ter no mínimo 8 caracteres');
  });

  it('descarta campos que não fazem parte do cadastro', () => {
    const result = registerSchema.safeParse({ ...validRegister, role: 'admin' });

    expect(result.data).toEqual(validRegister);
  });
});

describe('loginSchema', () => {
  it('aceita senha curta, porque a regra de tamanho mínimo vale só no cadastro', () => {
    expect(loginSchema.safeParse({ email: 'ana@exemplo.com', password: '123' }).success).toBe(true);
  });

  it('recusa senha vazia ou acima de 128 caracteres', () => {
    expect(errorFields(loginSchema, { email: 'ana@exemplo.com', password: '' })).toEqual(['password']);
    expect(loginSchema.safeParse({ email: 'ana@exemplo.com', password: 'a'.repeat(128) }).success).toBe(true);
    expect(errorFields(loginSchema, { email: 'ana@exemplo.com', password: 'a'.repeat(129) })).toEqual(['password']);
  });

  it('normaliza o e-mail', () => {
    const result = loginSchema.safeParse({ email: '  ANA@Exemplo.COM  ', password: 'x' });

    expect(result.data?.email).toBe('ana@exemplo.com');
  });

  it('recusa e-mail inválido', () => {
    expect(errorFields(loginSchema, { email: 'invalido', password: 'x' })).toEqual(['email']);
  });
});
