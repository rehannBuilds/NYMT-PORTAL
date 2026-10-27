# Owner account provisioning

`npm run accounts:provision-owner` is a local interactive command for the three owner-authorized identities in `scripts/provision-owner-accounts.mjs`. It is not an HTTP route and sends no email.

Before running it, open the Neon Console and select the existing `nymt-preview-test` branch. In its **Connect** panel, note the branch's endpoint hostname and database name. Run the command in an interactive PowerShell or terminal. It asks for the branch confirmation, expected host and database, and the connection string; all prompts are hidden. Use the connection string copied from that selected branch. The command compares its hostname/database with the values entered from the Connect panel, enforces PostgreSQL full TLS hostname verification, checks the connected database read-only, then requires a second explicit write confirmation.

The command never loads `.env.local`, Vercel environment variables, or Production configuration. If you cannot verify the branch in Neon Console, cancel before the write confirmation. Do not use a Production connection string.

For accounts without a password hash, it prompts twice for a password and stores a salted scrypt hash compatible with the application. For existing accounts with a password hash, it preserves that hash while setting the role and `email_verified` authorization flag. It preserves account IDs, project history, and all other database state. Re-running it is idempotent. It never sends verification or activation email.

The credentials previously shared in chat should be considered exposed. Use strong unique values at the hidden prompts, then rotate them after the first successful login.
