/** Force certificate-chain and hostname verification for PostgreSQL TLS connections. */
export function withFullSslVerification(connectionString: string) {
  if (!/^postgres(?:ql)?:\/\//i.test(connectionString)) {
    // Keep malformed local configuration from failing Next.js route collection.
    // The PostgreSQL driver will report the connection error when a DB call is made.
    return connectionString;
  }
  const queryIndex = connectionString.indexOf("?");
  const base = queryIndex === -1 ? connectionString : connectionString.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : connectionString.slice(queryIndex + 1);
  const params = new URLSearchParams(query);
  params.set("sslmode", "verify-full");
  return `${base}?${params.toString()}`;
}
