# App de Orçamento

App full stack para freelancers criarem, enviarem e acompanharem orçamentos.

## Stack

- Front-end: React + TypeScript + Vite
- API: Node + TypeScript + Express
- Banco: PostgreSQL (próximas etapas)

## Como rodar

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:3333/health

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