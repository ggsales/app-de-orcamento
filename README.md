# App de Orçamento

App full stack para freelancers criarem, enviarem e acompanharem orçamentos.

## Stack

- Front-end: React + TypeScript + Vite
- API: Node + TypeScript + Express
- Banco: PostgreSQL 17 (Docker) com Drizzle ORM
- Validação: zod
- Autenticação: Argon2id (`@node-rs/argon2`) e JWT (`jose`) em cookie `httpOnly`
- Testes: Vitest e Supertest

## Pré-requisitos

- Node.js 22 ou superior
- Docker (para o PostgreSQL)

## Como rodar

1. Instale as dependências:

```bash
npm install
```

2. Crie os arquivos de ambiente a partir dos exemplos:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
```

3. Preencha os valores:

- `.env` (raiz, usado pelo Docker): `POSTGRES_USER`, `POSTGRES_PASSWORD` e `POSTGRES_DB`.
- `apps/api/.env`: `DATABASE_URL` com os mesmos usuário, senha e banco do passo anterior, mais `SEED_USER_EMAIL` e `SEED_USER_PASSWORD` (usuário de demonstração) e `JWT_SECRET`. Para gerar um `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

4. Suba o banco, aplique as migrations e rode o seed:

```bash
docker compose up -d
npm run db:migrate -w @app-de-orcamento/api
npm run db:seed -w @app-de-orcamento/api
```

5. Inicie a API e o front-end:

```bash
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:3333/health

No dia a dia, basta `docker compose up -d` e `npm run dev`. Para pausar o banco use `docker compose stop`. O comando `docker compose down -v` apaga o volume e, com ele, todos os dados.

## Endpoints

| Método | Rota             | Descrição                                       | Autenticação |
| ------ | ---------------- | ----------------------------------------------- | ------------ |
| GET    | `/health`        | Verifica se a API está no ar                    | Não          |
| POST   | `/auth/register` | Cria uma conta                                  | Não          |
| POST   | `/auth/login`    | Autentica e define o cookie de sessão           | Não          |
| GET    | `/auth/me`       | Retorna o usuário autenticado                   | Sim          |
| POST   | `/auth/logout`   | Encerra a sessão apagando o cookie              | Não          |

## Scripts

| Comando             | O que faz                                             |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Inicia a API e o front-end em modo de desenvolvimento |
| `npm run build`     | Compila a API e o front-end                           |
| `npm run lint`      | Roda o ESLint                                         |
| `npm run typecheck` | Verifica os tipos com o TypeScript                    |
| `npm run test`      | Roda os testes                                        |

## Testes

Os testes da API (integração e unitários) usam um banco separado no mesmo container do PostgreSQL, para nunca tocar nos dados de desenvolvimento.

1. Com o Docker rodando, crie o banco de testes:

```bash
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "CREATE DATABASE propostas_test"'
```

2. Crie o arquivo `apps/api/.env.test` (ele fica fora do Git) com:

```env
NODE_ENV=test
DATABASE_URL=postgresql://USUARIO:SENHA@localhost:5432/propostas_test
JWT_SECRET=qualquer-texto-com-mais-de-32-caracteres
JWT_EXPIRES_IN_MINUTES=60
CORS_ORIGIN=http://localhost:5173
```

3. Rode os testes:

```bash
npm run test
```

As migrations são aplicadas automaticamente no banco de testes antes da execução. A configuração se recusa a rodar se o nome do banco não terminar em `_test`.

## Segurança

Decisões de segurança da autenticação e o motivo de cada uma.

### Senhas

- Hash com Argon2id (19 MiB de memória, 2 iterações, 1 thread), conforme a recomendação da OWASP. A senha nunca é armazenada nem devolvida pela API.
- No cadastro, a senha tem entre 8 e 128 caracteres. O teto evita que entradas gigantes sobrecarreguem o servidor, já que o Argon2 é intencionalmente custoso.

### Sessão

- Após o login, a API emite um token JWT (HS256, validade de 60 minutos) guardado em um cookie `httpOnly`, `SameSite=Lax` e `Secure` em produção.
- `httpOnly`: o JavaScript da página não consegue ler o token, o que reduz o impacto de uma falha de XSS. Por isso o token não fica em `localStorage`.
- `SameSite=Lax`: o navegador não envia o cookie em requisições `POST` vindas de outros sites, o que mitiga CSRF.
- A verificação do token fixa o algoritmo `HS256`, recusando `none` e qualquer outro.
- `GET /auth/me` consulta o banco, então um token válido de uma conta removida é recusado.

### Login e cadastro

- O login responde com a mesma mensagem (`E-mail ou senha inválidos`) para e-mail inexistente e senha errada. Quando o e-mail não existe, a senha é conferida contra um hash fictício para igualar o tempo de resposta e não revelar quais contas existem.
- O e-mail é normalizado (sem espaços e em minúsculas). A repetição é decidida pela restrição `unique` do banco, o que evita condição de corrida entre cadastros simultâneos.

### Proteções da API

- `helmet`: cabeçalhos de segurança, sem `X-Powered-By`.
- CORS com uma única origem configurável (`CORS_ORIGIN`) e credenciais.
- Limite de tentativas por IP: 10 falhas de login a cada 15 minutos e 10 cadastros por hora.
- Corpo das requisições limitado a 10 KB.
- Toda entrada é validada com zod, e campos desconhecidos são descartados.
- Erros padronizados em JSON: respostas `500` genéricas, com os detalhes apenas no log do servidor.

### Segredos e configuração

- As variáveis de ambiente são validadas na inicialização (por exemplo, `JWT_SECRET` com no mínimo 32 caracteres).
- Os arquivos `.env*` ficam fora do Git, exceto os `.env.example`.
- Os testes rodam em um banco separado, e a configuração se recusa a executar se o nome dele não terminar em `_test`.

### Limitações conhecidas

- O logout apaga o cookie, mas não invalida um token já emitido, que continua válido até expirar (não há lista de revogação).
- O limite de tentativas usa memória: reinicia junto com a API e não é compartilhado entre instâncias. Em produção seria necessário um armazenamento compartilhado (como Redis) e a configuração de `trust proxy` para identificar o IP real atrás de um proxy.
- A proteção contra CSRF depende de `SameSite=Lax`, sem token anti-CSRF dedicado.
- O cadastro informa quando um e-mail já existe (`409`), o que permite descobrir contas. É uma escolha de usabilidade, atenuada pelo limite de tentativas.
- Os logs de erro do servidor podem conter dados pessoais (como o e-mail de uma consulta que falhou), então o acesso a eles deve ser restrito em produção.
- Ainda não existem recuperação de senha, verificação de e-mail nem bloqueio por conta.
- O `npm audit` completo aponta avisos em ferramentas usadas só em desenvolvimento. O `npm audit --omit=dev`, que representa o que vai para produção, está sem vulnerabilidades.