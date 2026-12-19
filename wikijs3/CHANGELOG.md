<!-- https://contributors.home-assistant.io/apps/guides/presentation/#changelog -->
## 3.10.2.1

- A refused database connection now shows PostgreSQL's own reason (host,
  user, database, SSL) and tells a missing user apart from a pg_hba.conf
  refusal.
- Database setup no longer requires the admin user to be allowed into the
  `postgres` database: `template1` and the Wiki.js database are tried too.
- Documentation: which `pg_hba.conf` lines the app needs and which client
  address to use.

## 3.10.2

- Initial release, wrapping the official Wiki.js 3.10.2 image.
- Optional `db_admin_user` / `db_admin_password` options create the Wiki.js
  database user and database when they are missing.
- Checks the database before Wiki.js starts (reachable, PostgreSQL 17+,
  permissions) and explains in the log what to fix; waits up to 90 seconds
  for a database app that is still starting.
