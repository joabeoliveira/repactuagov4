import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import pg from "pg";

const { Pool } = pg;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDatabase(pool, maxAttempts = 5) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await pool.query(
        "SELECT current_database() AS db, current_schema() AS schema_name, now() AS server_time, split_part(version(), ' ', 1) || ' ' || split_part(version(), ' ', 2) AS pg_version",
      );
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      console.log(`Aguardando PostgreSQL ficar pronto (tentativa ${attempt}/${maxAttempts})...`);
      await sleep(2000);
    }
  }
}

function createAuthInstance(pool, databaseUrl) {
  const secret = process.env.BETTER_AUTH_SECRET?.trim() ?? "";
  const baseURL = process.env.BETTER_AUTH_URL?.trim() ?? "";
  if (!databaseUrl || secret.length < 32 || !baseURL) return null;
  let parsedUrl;
  try {
    parsedUrl = new URL(baseURL);
  } catch {
    return null;
  }
  return betterAuth({
    database: pool,
    secret,
    baseURL,
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    plugins: [admin()],
    rateLimit: { enabled: process.env.NODE_ENV !== "test", storage: "database", window: 60, max: 30 },
    advanced: { ipAddress: { ipAddressHeaders: [] }, useSecureCookies: parsedUrl.protocol === "https:" },
  });
}

function maskDatabaseTarget(connectionString) {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname || "(host não informado)";
    const port = parsed.port || "5432";
    const dbName = parsed.pathname.replace(/^\//, "") || "(banco padrão)";
    return `${host}:${port}/${dbName}`;
  } catch {
    return "(formato de DATABASE_URL inválido)";
  }
}

function checkEnvironment() {
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  const authUrl = process.env.BETTER_AUTH_URL?.trim() ?? "";
  const authSecret = process.env.BETTER_AUTH_SECRET?.trim() ?? "";
  const openaiKey = process.env.OPENAI_API_KEY?.trim() ?? "";

  let authUrlStatus = "ausente";
  if (authUrl) {
    try {
      const parsed = new URL(authUrl);
      authUrlStatus = parsed.protocol === "https:" ? "configurada (HTTPS)" : `configurada (${parsed.protocol.replace(":", "").toUpperCase()})`;
    } catch {
      authUrlStatus = "inválida";
    }
  }

  let authSecretStatus = "ausente";
  if (authSecret) {
    authSecretStatus = authSecret.length >= 32 ? "configurada (>= 32 chars)" : "curta (< 32 chars)";
  }

  return {
    databaseUrl,
    report: {
      DATABASE_URL: databaseUrl ? `configurada (${maskDatabaseTarget(databaseUrl)})` : "ausente",
      BETTER_AUTH_URL: authUrlStatus,
      BETTER_AUTH_SECRET: authSecretStatus,
      OPENAI_API_KEY: openaiKey ? "configurada" : "ausente",
    },
  };
}

const CORE_TABLES_DDL = `
  CREATE TABLE IF NOT EXISTS ai_user_limits (
    user_id text PRIMARY KEY,
    daily_limit integer NOT NULL CHECK (daily_limit BETWEEN 0 AND 10000)
  );

  CREATE TABLE IF NOT EXISTS ai_daily_usage (
    user_id text NOT NULL,
    usage_date date NOT NULL,
    count integer NOT NULL CHECK (count >= 0),
    PRIMARY KEY (user_id, usage_date)
  );

  CREATE TABLE IF NOT EXISTS plan_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id text NOT NULL,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    current_version integer NOT NULL DEFAULT 1 CHECK (current_version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz
  );

  ALTER TABLE plan_documents ADD COLUMN IF NOT EXISTS archived_at timestamptz;

  CREATE INDEX IF NOT EXISTS plan_documents_owner_updated_idx
    ON plan_documents (owner_user_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS plan_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES plan_documents(id) ON DELETE RESTRICT,
    version_number integer NOT NULL CHECK (version_number > 0),
    snapshot_json jsonb NOT NULL,
    engine_version text NOT NULL,
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (plan_id, version_number)
  );

  ALTER TABLE plan_versions DROP CONSTRAINT IF EXISTS plan_versions_plan_id_fkey;
  ALTER TABLE plan_versions ADD CONSTRAINT plan_versions_plan_id_fkey
    FOREIGN KEY (plan_id) REFERENCES plan_documents(id) ON DELETE RESTRICT;

  CREATE INDEX IF NOT EXISTS plan_versions_plan_version_idx
    ON plan_versions (plan_id, version_number DESC);

  CREATE TABLE IF NOT EXISTS cct_catalog (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mediator_registration text NOT NULL CHECK (char_length(mediator_registration) BETWEEN 1 AND 80),
    labor_union_category text NOT NULL CHECK (char_length(labor_union_category) BETWEEN 1 AND 180),
    employer_union text NOT NULL CHECK (char_length(employer_union) BETWEEN 1 AND 180),
    state char(2) NOT NULL,
    valid_from date NOT NULL,
    valid_to date NOT NULL CHECK (valid_to >= valid_from),
    document_url text NOT NULL CHECK (char_length(document_url) BETWEEN 1 AND 2048),
    territorial_scope text NOT NULL DEFAULT '' CHECK (char_length(territorial_scope) <= 1800),
    review_note text NOT NULL DEFAULT '' CHECK (char_length(review_note) <= 1000),
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (mediator_registration, state, valid_from, valid_to)
  );

  CREATE INDEX IF NOT EXISTS cct_catalog_state_registration_idx
    ON cct_catalog (state, mediator_registration);

  CREATE OR REPLACE FUNCTION reject_plan_version_mutation() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'plan_versions are immutable';
  END;
  $$ LANGUAGE plpgsql;

  DROP TRIGGER IF EXISTS plan_versions_no_update ON plan_versions;
  DROP TRIGGER IF EXISTS plan_versions_no_delete ON plan_versions;
  DROP TRIGGER IF EXISTS plan_versions_no_mutation ON plan_versions;
  CREATE TRIGGER plan_versions_no_mutation
    BEFORE UPDATE OR DELETE ON plan_versions
    FOR EACH ROW EXECUTE FUNCTION reject_plan_version_mutation();
`;

const USER_FOREIGN_KEYS_DDL = `
  ALTER TABLE ai_user_limits DROP CONSTRAINT IF EXISTS ai_user_limits_user_id_fkey;
  ALTER TABLE ai_user_limits ADD CONSTRAINT ai_user_limits_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE;

  ALTER TABLE ai_daily_usage DROP CONSTRAINT IF EXISTS ai_daily_usage_user_id_fkey;
  ALTER TABLE ai_daily_usage ADD CONSTRAINT ai_daily_usage_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE;

  ALTER TABLE plan_documents DROP CONSTRAINT IF EXISTS plan_documents_owner_user_id_fkey;
  ALTER TABLE plan_documents ADD CONSTRAINT plan_documents_owner_user_id_fkey
    FOREIGN KEY (owner_user_id) REFERENCES "user"(id) ON DELETE RESTRICT;

  ALTER TABLE plan_versions DROP CONSTRAINT IF EXISTS plan_versions_created_by_fkey;
  ALTER TABLE plan_versions ADD CONSTRAINT plan_versions_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES "user"(id) ON DELETE RESTRICT;

  ALTER TABLE cct_catalog DROP CONSTRAINT IF EXISTS cct_catalog_created_by_fkey;
  ALTER TABLE cct_catalog ADD CONSTRAINT cct_catalog_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES "user"(id) ON DELETE RESTRICT;
`;

const EXPECTED_TABLES = [
  "ai_user_limits",
  "ai_daily_usage",
  "plan_documents",
  "plan_versions",
  "cct_catalog",
];

async function main() {
  const { databaseUrl, report } = checkEnvironment();

  console.log("=== PlanilhaGov / RepactuaGov · Inicialização de Produção ===");
  console.log("Variáveis de ambiente:");
  for (const [key, status] of Object.entries(report)) {
    console.log(`  - ${key}: ${status}`);
  }

  if (!databaseUrl) {
    console.error("Erro: DATABASE_URL não configurada. Defina a conexão PostgreSQL antes de executar este script.");
    process.exitCode = 1;
    return;
  }

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const ping = await waitForDatabase(pool);
    const info = ping.rows[0];
    console.log(`Conexão PostgreSQL validada: ${info.pg_version} | banco=${info.db} | schema=${info.schema_name}`);

    const auth = createAuthInstance(pool, databaseUrl);
    if (auth) {
      await (await auth.$context).runMigrations();
      console.log("Migrações de autenticação (Better Auth) verificadas/aplicadas.");
    } else {
      console.log("Aviso: BETTER_AUTH_URL ou BETTER_AUTH_SECRET (>= 32 chars) ausentes; pulando migração do Better Auth.");
    }

    await pool.query(CORE_TABLES_DDL);

    const authCheck = await pool.query(`SELECT to_regclass('public."user"') IS NOT NULL AS has_user_table`);
    const hasUserTable = Boolean(authCheck.rows[0]?.has_user_table);

    if (hasUserTable) {
      await pool.query(USER_FOREIGN_KEYS_DDL);
      console.log('Chaves estrangeiras vinculadas à tabela de autenticação "user".');
    } else {
      console.log(
        'Aviso: tabela "user" (Better Auth) ainda não encontrada. Tabelas da aplicação foram criadas; execute novamente após a migração do Better Auth para vincular as chaves estrangeiras.',
      );
    }

    const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim() ?? "";
    const adminPassword = process.env.INITIAL_ADMIN_PASSWORD ?? "";
    if (auth && hasUserTable && adminEmail && adminPassword) {
      if (adminPassword.length < 12 || adminPassword.length > 128) {
        console.warn("Aviso: INITIAL_ADMIN_PASSWORD precisa ter entre 12 e 128 caracteres; criação do admin ignorada.");
      } else {
        const existingAdmin = await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1) LIMIT 1', [adminEmail]);
        if (existingAdmin.rowCount === 0) {
          await auth.api.createUser({
            body: { email: adminEmail, password: adminPassword, name: "Administrador", role: "admin" },
          });
          console.log("Administrador inicial criado com sucesso. Remova INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD após o primeiro login.");
        } else {
          console.log("Administrador inicial já existe; nenhuma alteração necessária.");
        }
      }
    }

    const tablesResult = await pool.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])
       ORDER BY table_name`,
      [EXPECTED_TABLES],
    );
    const existing = new Set(tablesResult.rows.map((row) => row.table_name));

    console.log("Tabelas verificadas:");
    for (const table of EXPECTED_TABLES) {
      console.log(`  - ${table}: ${existing.has(table) ? "OK" : "AUSENTE"}`);
    }

    const missing = EXPECTED_TABLES.filter((table) => !existing.has(table));
    if (missing.length > 0) {
      console.error(`Erro: tabelas ausentes após inicialização: ${missing.join(", ")}`);
      process.exitCode = 1;
      return;
    }

    console.log("Inicialização concluída com sucesso (execução idempotente).");
  } catch (error) {
    const message = error instanceof Error ? error.message : "erro desconhecido";
    console.error(`Falha na inicialização do banco: ${message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

await main();
