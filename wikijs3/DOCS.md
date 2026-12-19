# Home Assistant App: Wiki.js 3

[Wiki.js 3](https://js.wiki) is a modern, open source wiki. This app runs the
official Wiki.js image unchanged; it only turns the options below into a
Wiki.js configuration file.

## Before you start: PostgreSQL

Wiki.js 3 keeps everything (pages, users, settings, uploads) in
**PostgreSQL 17 or later**. This app does not include a database: point it at
one you already run, either another Home Assistant app or a server elsewhere
on your network. Home Assistant apps that provide one include:

- **TimescaleDB** (expaso), PostgreSQL 18 from version 6.
  Superuser `postgres`, password from its `postgres_password` option
  (`homeassistant` if never set).
- **Postgres 17** (alexbelgium). Superuser `postgres`, password from its
  `POSTGRES_PASSWORD` option. Its hostname is `db21ed7f-postgres-latest`.

### Finding the hostname of a database app

Apps reach each other by hostname. Open the database app's page in Home
Assistant: the browser address ends with its slug, for example
`.../db21ed7f_postgres_latest/info`. The hostname is that slug with
underscores changed to hyphens: `db21ed7f-postgres-latest`.

You can also use your Home Assistant's address (for example
`homeassistant.local`) if the database app publishes port 5432 on its
**Network** settings.

### Allowing the connections (pg_hba.conf)

PostgreSQL only accepts connections that a line in its `pg_hba.conf` allows.
Database apps usually allow every user with a password already, so you may
not need this. If the app log says `no pg_hba.conf entry`, add lines like
these, replacing the placeholders:

```
# TYPE  DATABASE                       USER            ADDRESS          METHOD
host    <wiki_db>                      <wiki_user>     <client_address> scram-sha-256
host    postgres,template1,<wiki_db>   <admin_user>    <client_address> scram-sha-256
```

- `<wiki_db>` and `<wiki_user>`: the **Database name** and **Database
  user** options (`wiki` and `wikijs` by default). Wiki.js always needs
  this line.
- `<admin_user>`: the **Database admin user** option. Only needed while
  the app creates the database; remove it afterwards if you like. The app
  logs in to `postgres`, or `template1` or `<wiki_db>` if that is refused.
- `<client_address>`: where the connection comes **from**, not the
  PostgreSQL server's address:
  - PostgreSQL runs as a Home Assistant app: `172.30.32.0/23`, the internal
    network all apps share. Use the range: an app's own IP changes when it
    restarts.
  - PostgreSQL runs on another machine: your Home Assistant machine's IP,
    for example `192.168.1.50/32`.

  The address in the error message (`no pg_hba.conf entry for host
  "..."`) is exactly the one PostgreSQL saw.
- `METHOD`: use the same as your other lines; keep `md5` if the server
  still uses it.

Each line takes one address (one IP, or one range in CIDR notation); the
database and user columns take comma-separated lists. PostgreSQL uses the
first line that matches, so put these above any `reject` line. Then reload
the configuration as a superuser:

```sql
SELECT pg_reload_conf();
```

## Installation

1. Add this repository to the app store.
2. Install the **Wiki.js 3** app.
3. On the **Configuration** tab, fill in **Database host** and choose a
   **Database password** for Wiki.js.
4. Let the app create the database (easiest), or create it yourself:
   - **Automatically:** also fill in **Database admin user** and **Database
     admin password** with the database app's superuser, usually `postgres`.
     On start the app creates the user and database named in the options if
     they are missing. It never changes or deletes anything that already
     exists. Once the log says `Database is ready`, you can clear both admin
     fields.
   - **By hand:** run this as the superuser (in pgAdmin or `psql`), with the
     same password as in the app options:

     ```sql
     CREATE USER wikijs WITH PASSWORD 'change-me';
     CREATE DATABASE wiki OWNER wikijs;
     ```

5. If your PostgreSQL server restricts connections, allow them first: see
   [Allowing the connections](#allowing-the-connections-pg_hbaconf).
6. Start the app and check the log for `HTTP Server: [ RUNNING ]`.
7. Click **Open web UI** (port 3000) and finish the Wiki.js setup in your
   browser.

Wiki.js creates its schema and tables itself on the first start.

## Configuration

| Option              | Default  | Description                                                      |
| ------------------- | -------- | ---------------------------------------------------------------- |
| `db_host`           | required | Hostname or IP address of the PostgreSQL server.                 |
| `db_port`           | `5432`   | Port of the PostgreSQL server.                                   |
| `db_name`           | `wiki`   | Database Wiki.js uses.                                           |
| `db_user`           | `wikijs` | Database user Wiki.js connects as. It should own the database.   |
| `db_pass`           | required | Password of the database user.                                   |
| `db_admin_user`     | empty    | Optional. Superuser (or role with CREATEROLE and CREATEDB) used to create the user and database when they are missing. |
| `db_admin_password` | empty    | Optional. Password of the admin user.                            |
| `db_schema`         | `wiki`   | Schema Wiki.js keeps its tables in. Created if missing.          |
| `db_ssl`            | `false`  | Connect to PostgreSQL over SSL. The certificate must be trusted. |
| `log_level`         | `info`   | `error`, `warn`, `info` or `debug`.                              |
| `offline`           | `false`  | Make no requests to upstream services (icons, locales, updates). |

Everything else (site URL, authentication, storage targets, mail and so on)
is set in the Wiki.js administration area.

## Troubleshooting

Before Wiki.js starts, the app checks the database connection and writes
what is wrong to the log, in lines starting with `[wikijs3]`:

- **Waiting up to 90s for PostgreSQL**: the database is not reachable yet,
  normal while Home Assistant is still starting its apps. If it gives up,
  check the host, the port and that the database app is running.
- **The host ... could not be found**: wrong **Database host**; see
  [Finding the hostname of a database app](#finding-the-hostname-of-a-database-app).
- **PostgreSQL rejected the password**: **Database password** (or the admin
  password) does not match the one stored in PostgreSQL. The app never
  changes the password of an existing user; change it in PostgreSQL with
  `ALTER USER wikijs WITH PASSWORD '...';`.
- **refused the connection: no pg_hba.conf entry ...**: the server's
  `pg_hba.conf` does not let that user connect to that database from Home
  Assistant. The message names the address, user and database; add a
  matching line as in
  [Allowing the connections](#allowing-the-connections-pg_hbaconf). If it
  says `no encryption` and the server only allows SSL, turn on **Use SSL**
  instead.
- **has no user ...**: the admin or database user name does not exist in
  PostgreSQL. A pgAdmin login is not a PostgreSQL user.
- **Database ... does not exist**: create it, or fill in the admin user and
  password so the app creates it.
- **needs PostgreSQL 17 or later**: upgrade the database server or use
  another one.
- **cannot create tables / cannot create schema**: the Wiki.js user does not
  own the database or schema; the log shows the SQL that fixes it.

## Data and backups

- The wiki itself lives in PostgreSQL: back up the database.
- `/data/wiki` holds the generated configuration and Wiki.js's cache. It is
  part of Home Assistant backups of this app but can be rebuilt.
- If you add a local disk or git storage target, put its path under
  `/data/wiki` so it is kept and backed up.

## Notes

- Wiki.js is served directly on port 3000; it does not run behind Home
  Assistant ingress. Put it behind your reverse proxy for HTTPS.
- The app version follows the Wiki.js release it wraps.

## Support

- Wiki.js documentation: <https://docs.js.wiki>
- Issues with this app: <https://github.com/nuditarian/ha-app-wikijs3/issues>
