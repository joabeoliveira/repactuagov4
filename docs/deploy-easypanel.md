# Deploy em Produção no EasyPanel

Este guia descreve como publicar o **PlanilhaGov / RepactuaGov** no **EasyPanel** usando um serviço **App (Dockerfile)** conectado a um serviço **PostgreSQL 17**.

---

## 1. Pré-requisitos

- Projeto criado no EasyPanel com acesso ao repositório Git da aplicação.
- Domínio com HTTPS configurado no EasyPanel (obrigatório para `BETTER_AUTH_URL` em produção).
- Chave de API de pelo menos um provedor de IA (`OPENAI_API_KEY`) caso utilize os recursos assistidos por IA.

---

## 2. Criar o serviço PostgreSQL 17

1. No projeto do EasyPanel, clique em **Create Service → Postgres**.
2. Selecione a imagem **PostgreSQL 17** (`postgres:17`).
3. Defina:
   - **Database:** `planilhagov`
   - **User:** `planilhagov`
   - **Password:** gere uma senha forte e exclusiva.
4. Após o serviço subir, copie a **Internal Connection URL** exibida pelo EasyPanel. Ela terá formato semelhante a:
   ```text
   postgresql://planilhagov:SUA_SENHA@<nome-do-servico-postgres>:5432/planilhagov
   ```

---

## 3. Criar o serviço App via Dockerfile

1. No mesmo projeto do EasyPanel, clique em **Create Service → App**.
2. Em **Source**, conecte o repositório Git e a branch de produção.
3. Em **Build**, selecione **Dockerfile** apontando para `./Dockerfile` (raiz do repositório).
4. Em **Domains / Ports**, associe o domínio HTTPS e aponte a porta interna do container para **`3000`**.
5. O `Dockerfile` já declara `HEALTHCHECK` apontando para `GET /api/health` na porta `3000`.

---

## 4. Variáveis de ambiente obrigatórias

Configure as variáveis abaixo na aba **Environment** do serviço App no EasyPanel:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim | String de conexão interna do serviço PostgreSQL 17 criado no passo 2. |
| `BETTER_AUTH_URL` | Sim | URL pública HTTPS da aplicação (ex.: `https://planilhagov.seuorgao.gov.br`). Em `NODE_ENV=production`, HTTPS é obrigatório. |
| `BETTER_AUTH_SECRET` | Sim | Segredo aleatório com **no mínimo 32 caracteres**. Gere localmente com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `OPENAI_API_KEY` | Sim (para IA) | Chave da API OpenAI usada nas rotas de assistência e geração de planilha por IA. |

### Variáveis opcionais

- `OPENAI_MODEL`: modelo padrão da OpenAI (padrão do projeto: `gpt-6-luna`).
- `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL`: chave e modelo alternativos para pesquisa/assistência.
- `GEMINI_API_KEY` / `GEMINI_MODEL`: chave e modelo alternativos Gemini.

> **Segurança:** nunca versione `.env.local` ou chaves reais no repositório Git.

---

## 5. Inicialização automática do banco de dados em produção

Não é necessário executar comandos manuais no console do container:

- Quando `DATABASE_URL` está configurada, o próprio `CMD` do `Dockerfile` executa `node scripts/init-production.mjs` de forma idempotente antes de subir `node server.js`:
  1. aguarda o PostgreSQL 17 aceitar conexões;
  2. aplica as migrações de autenticação do Better Auth (`user`, `session`, `account`, `verification`);
  3. cria as tabelas da aplicação (`plan_documents`, `plan_versions`, `cct_catalog`, `ai_user_limits`, `ai_daily_usage`), índices, chaves estrangeiras e o gatilho de imutabilidade;
  4. se `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` (12 a 128 caracteres) estiverem definidos e o e-mail ainda não existir, cria o administrador automaticamente (**remova essas duas variáveis após o primeiro login**).
- Se `DATABASE_URL` não estiver configurada, o container pula a inicialização do banco e inicia normalmente em modo demonstrativo.
- O script **não exibe senhas ou chaves** nos logs e pode ser reexecutado com segurança a cada redeploy.

---

## 6. Verificação pós-deploy (`/api/health`)

1. Acesse o endpoint de saúde no domínio publicado:
   ```bash
   curl -i https://seu-dominio/api/health
   ```
   Resposta esperada: HTTP `200 OK` com corpo:
   ```json
   {"status":"ok"}
   ```
2. Abra a aplicação no navegador e confirme:
   - Carregamento sem erros de console ou redirecionamento inseguro.
   - Tela **Configurações gerais** salvando órgão/UASG e aplicando parâmetros padrão.
   - Exportações **Excel (.xlsx)** e **PDF** gerando arquivos com cabeçalho institucional.
   - Logs do container no EasyPanel sem falhas de conexão com `DATABASE_URL`.
