# Security checklist (initial release)

- [ ] Discord OAuth2 authorization-code exchange server-side; unpredictable expiring one-time state, exact registered redirect URI, verify callback and use minimum identity scope. Evaluate provider PKCE support during implementation. No tokens in browser storage, logs or Git.
- [ ] Opaque session tokens from cryptographic RNG; store only token hashes. HttpOnly, Secure (HTTPS), SameSite cookies; rotate sessions after login/privilege changes; expiry, revocation and logout.
- [ ] CSRF defense for mutating API calls (token and origin verification); no mutation from GET except protocol-mandated OAuth callback with state. CORS deny untrusted origins.
- [ ] Server-side deny-by-default membership/role checks, guild-bound resource queries and cross-guild integration tests; recheck privileges on protected writes.
- [ ] Bootstrap first administrator by explicit, documented authorized process, not user-controlled OAuth data. Audit role changes and deactivate departed members.
- [ ] Runtime request schemas, bounded payloads/page sizes, upload restrictions, parameterized ORM queries. Escape user content; no arbitrary HTML, dangerous links or eval.
- [ ] Rate limits on auth, imports, reports and mutation endpoints. Safe errors and structured redacted logs with request ID.
- [ ] Separate app and migration database credentials; restrict ledger/audit DML to insert/read. Keep private MariaDB network, TLS externally, encrypted backups and least privilege.
- [ ] Secrets out of repository, frontend, container image and build logs; rotate exposed values and session credentials.
- [ ] Install pinned, supported dependencies using lockfile; review dependency advisories, license and provenance. No copy-paste of secrets or unsourced code.
- [ ] Apply secure response headers, CSP appropriate to build, HSTS once HTTPS is stable, and secure reverse proxy configuration. Configure Express proxy trust narrowly.
- [ ] Audit consequential actions with actor, timestamp, entity IDs, reason and request ID; redact sensitive fields. Log unsuccessful authorization appropriately, without storing secrets. Restrict audit exports.
- [ ] Protect CSV exports from injection; avoid raw guild log retention. Agree privacy/data retention; provide controlled access and removal process for non-ledger personal data without rewriting historical point facts.
- [ ] Test concurrent writes, rollback, retries, privilege changes and cross-tenant access. Review migration SQL and restore backups before release.
- [ ] Production release requires explicit owner approval and documented rollback, backup, recovery and security review.

Treat all uploaded files and external text as untrusted. Audit append-only does not imply cryptographic tamper-proofing against database administrators; stronger controls can be evaluated later.
