# Migrations

Prisma versioned migration history. The current head is
`20261223000000_ai012_safety_transaction` and every migration SHA-256 is recorded in
`checksums.json`.

Rules:

- migrations are generated from the accepted model and supplemented with reviewed SQL;
- every custom mechanism carries its relevant Accepted source/implementation rationale;
- applied migration files and checksums are immutable; append a migration instead of editing history;
- `catalog-fingerprint.json` fixes normalized PostgreSQL catalog semantics, object owners, ACL, and
  default privileges in addition to object names;
- schema and roles are created by the separate bootstrap entrypoint before migrations run;
- production/shared environments use the one-shot migration entrypoint and never `db push`;
- destructive changes require backup, compatibility, deletion-ledger, and restore impact review;
- down migration is not used to pretend deleted or cryptographically erased data can be restored.

AI-012 rollback requires draining the Safety suppression and retention handlers,
dropping `ai012_safety_transition` before its function, and removing its closed
queue functions with their grants. Keep existing Safety state, expiry timestamps,
and terminal cancellations. Keep resource catalog writes restricted to migration
ownership.
