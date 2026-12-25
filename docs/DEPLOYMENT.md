# Deployment plan (future, not executed)

Target: owner's CentOS Stream 10 server, existing nginx and Docker environment. No hostname, port allocation, database credentials or production services have been selected or modified.

## Proposed topology
- Existing nginx terminates HTTPS and forwards to dedicated application loopback port.
- Application serves built frontend and REST API via same origin, or nginx serves static assets.
- Dedicated Compose network and named MariaDB volume; no public database listener. Evaluate dedicated DB container versus isolated database/schema on existing MariaDB only after owner approval.
- Non-root application process, minimal pinned container images, separate app and migrator credentials, restricted filesystem access and persistent backup storage.
- Do not run PM2 inside Compose containers; container restart policy is sufficient. Existing PM2 services remain untouched.

## Preflight
Confirm Docker/Compose versions, available ports, disk, CPU/RAM, timezone, DNS, TLS, firewall, SELinux policy and backup destination. Select a hostname and register exact Discord redirect URI. Keep secrets in a protected deployment environment file outside Git. Preserve existing services and configuration.

## Release checklist
Build/test artifacts; run a restore rehearsal; snapshot/backup DB; apply reviewed migrations with migrator credentials; start application; verify health, login, authorization and sample reports; inspect logs; review nginx config using nginx -t before approved reload. Document rollback and forward-fix strategy; schema changes may prevent simple downgrade.

## Backups
Proposed daily consistent MariaDB backup plus approved retention and off-host encrypted copy. Verify checksum and periodically restore into isolated test DB. Include migration version and time; keep credentials separate. Define RPO/RTO with guild owner. Export CSV is not a replacement for a database backup.

No commands targeting production are included. Deploy only after explicit approval.
