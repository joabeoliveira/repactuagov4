import { getAuth } from "../src/server/auth";
import { database } from "../src/server/quota";

const auth = getAuth();
await (await auth.$context).runMigrations();
await database().query(`
  CREATE TABLE IF NOT EXISTS ai_user_limits (
    user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    daily_limit integer NOT NULL CHECK (daily_limit BETWEEN 0 AND 10000)
  );
  CREATE TABLE IF NOT EXISTS ai_daily_usage (
    user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    usage_date date NOT NULL,
    count integer NOT NULL CHECK (count >= 0),
    PRIMARY KEY (user_id, usage_date)
  );
  CREATE TABLE IF NOT EXISTS plan_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    current_version integer NOT NULL DEFAULT 1 CHECK (current_version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz
  );
  ALTER TABLE plan_documents ADD COLUMN IF NOT EXISTS archived_at timestamptz;
  ALTER TABLE plan_documents DROP CONSTRAINT IF EXISTS plan_documents_owner_user_id_fkey;
  ALTER TABLE plan_documents ADD CONSTRAINT plan_documents_owner_user_id_fkey
    FOREIGN KEY (owner_user_id) REFERENCES "user"(id) ON DELETE RESTRICT;
  CREATE INDEX IF NOT EXISTS plan_documents_owner_updated_idx
    ON plan_documents (owner_user_id, updated_at DESC);
  CREATE TABLE IF NOT EXISTS plan_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES plan_documents(id) ON DELETE RESTRICT,
    version_number integer NOT NULL CHECK (version_number > 0),
    snapshot_json jsonb NOT NULL,
    engine_version text NOT NULL,
    created_by text NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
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
    created_by text NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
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
`);
console.log("Estrutura de autenticação, cotas e versões de planilha preparada.");
await database().end();
