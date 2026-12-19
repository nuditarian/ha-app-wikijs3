# Home Assistant App: Wiki.js 3

[Wiki.js 3](https://js.wiki) is a modern, open source wiki. This app runs the
official Wiki.js image unchanged; it only turns the options below into a
Wiki.js configuration file.

## Before you start: PostgreSQL

Wiki.js 3 keeps everything (pages, users, settings, uploads) in
**PostgreSQL 17 or later**. This app does not include a database: point it at
one you already run, either another Home Assistant app or a server elsewhere
on your network.

Create an empty database and a user that owns it, for example:

```sql
CREATE USER wikijs WITH PASSWORD 'change-me';
CREATE DATABASE wiki OWNER wikijs;
```

Wiki.js creates its schema and tables on the first start.

## Installation

1. Add this repository to the app store.
2. Install the **Wiki.js 3** app.
3. On the **Configuration** tab, fill in at least **Database host** and
   **Database password**.
4. Start the app and check the log for `HTTP Server: [ RUNNING ]`.
5. Click **Open web UI** (port 3000) and finish the Wiki.js setup in your
   browser.

## Configuration

| Option      | Default  | Description                                                   |
| ----------- | -------- | ------------------------------------------------------------- |
| `db_host`   | required | Hostname or IP address of the PostgreSQL server.              |
| `db_port`   | `5432`   | Port of the PostgreSQL server.                                |
| `db_name`   | `wiki`   | Database Wiki.js uses. It must already exist.                 |
| `db_user`   | `wikijs` | Database user.                                                |
| `db_pass`   | required | Password of the database user.                                |
| `db_schema` | `wiki`   | Schema Wiki.js keeps its tables in. Created if missing.       |
| `db_ssl`    | `false`  | Connect to PostgreSQL over SSL.                               |
| `log_level` | `info`   | `error`, `warn`, `info` or `debug`.                           |
| `offline`   | `false`  | Make no requests to upstream services (icons, locales, updates). |

Everything else (site URL, authentication, storage targets, mail and so on)
is set in the Wiki.js administration area.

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
