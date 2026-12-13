/** Refuse database-mutating integration tests outside a disposable local test database. */
export function assertIsolatedIntegrationDatabase(): void {
  if (!process.env.DATABASE_URL) throw new Error("Configure DATABASE_URL para uma base local descartável de teste.");
  const databaseUrl = new URL(process.env.DATABASE_URL);
  const databaseName = databaseUrl.pathname.replace(/^\//, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) || !/(?:^|[_-])test(?:$|[_-])/i.test(databaseName)) {
    throw new Error("Testes de integração exigem uma base PostgreSQL local descartável cujo nome contenha test.");
  }
}
