// =============================================================================
// Prepare Wiki.js 3 to start from the Home Assistant app options.
//
//   node prepare.mjs <options.json> <config.yml> <db_pass file> <data path>
//
// 1. Optionally creates the Wiki.js database user and database, when the
//    db_admin_* options name a PostgreSQL role allowed to do so. Nothing that
//    exists already is changed, so this is safe on every start.
// 2. Checks that Wiki.js can connect, that the server is PostgreSQL 17 or
//    later, and that the user may create the Wiki.js schema, and explains in
//    plain words what to fix when it cannot.
// 3. Writes the Wiki.js config file (JSON, which is valid YAML) and the
//    password file Wiki.js reads through DB_PASS_FILE.
//
// Uses the node-postgres client Wiki.js itself ships, so the upstream image
// needs nothing added.
// =============================================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const pg = createRequire('/wiki/backend/package.json')('pg')

const MIN_PG_VERSION = 170000
const WAIT_FOR_SERVER_SECONDS = 90

const [optionsPath, configPath, passPath, dataPath] = process.argv.slice(2)
const o = JSON.parse(readFileSync(optionsPath, 'utf8'))

const log = (msg) => console.info(`[wikijs3] ${msg}`)
const fail = (msg) => {
  console.error(`[wikijs3] ERROR: ${msg}`)
  process.exit(1)
}

class Explained extends Error {}

const where = () => `${o.db_host}:${o.db_port}`

// Turns a connection or query error into something a person can act on.
function explain(err, user, database) {
  const hint = {
    ENOTFOUND: `The host "${o.db_host}" could not be found. Check "Database host": for another Home Assistant app use its hostname (see the Documentation tab), otherwise the server's name or IP address.`,
    EAI_AGAIN: `The host "${o.db_host}" could not be looked up right now. Check "Database host" and your network.`,
    ECONNREFUSED: `Nothing accepted the connection at ${where()}. Check that PostgreSQL is running and that "Database host" and "Database port" are right.`,
    ETIMEDOUT: `The connection to ${where()} timed out. Check the host, the port and any firewall in between.`,
    EHOSTUNREACH: `The host at ${where()} cannot be reached from Home Assistant.`,
    '28P01': `PostgreSQL rejected the password for user "${user}".`,
    '3D000': `Database "${database}" does not exist on ${where()}. Create it (see the Documentation tab), or fill in "Database admin user" and "Database admin password" and the app creates it for you.`,
    '57P03': `PostgreSQL at ${where()} is still starting up.`,
    '53300': `PostgreSQL at ${where()} has no free connections left (max_connections).`
  }[err.code]
  if (hint) return hint
  if (err.code === '28000') {
    if (/role .* does not exist/i.test(err.message)) {
      return `PostgreSQL at ${where()} has no user "${user}" (${err.message}). Check the user name; it must be a PostgreSQL role, not a pgAdmin login.`
    }
    return (
      `PostgreSQL at ${where()} refused the connection: ${err.message}. ` +
      `Add a line to the server's pg_hba.conf allowing user "${user}" to connect to database "${database}" from that address` +
      `${/no encryption/i.test(err.message) ? ', or turn on "Use SSL" if the server only allows SSL connections' : ''}, then reload PostgreSQL.`
    )
  }
  if (/does not support SSL/i.test(err.message)) {
    return `"Use SSL" is on, but the server at ${where()} does not accept SSL connections. Turn "Use SSL" off.`
  }
  if (/self[- ]signed|unable to verify|certificate/i.test(err.message)) {
    return `The server's SSL certificate could not be verified (${err.message}). Wiki.js only accepts certificates signed by a trusted authority; use one, or turn "Use SSL" off on a trusted network.`
  }
  return `Could not connect to PostgreSQL at ${where()} as "${user}": ${err.message}`
}

// Errors that can mean "not reachable yet", e.g. the database app is still
// starting at boot. A Home Assistant app's hostname only resolves while its
// container exists, so an unknown host is waited for too.
const isTransient = (err) =>
  ['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH', '57P03'].includes(err.code)

async function connect(user, password, database) {
  const deadline = Date.now() + WAIT_FOR_SERVER_SECONDS * 1000
  let waited = false
  for (;;) {
    const client = new pg.Client({
      host: o.db_host,
      port: o.db_port,
      user,
      password,
      database,
      // The same SSL settings Wiki.js uses (core/db.ts): verified certificates only.
      ssl: o.db_ssl ? { rejectUnauthorized: true } : false,
      connectionTimeoutMillis: 10000,
      application_name: 'Wiki.js HA app setup'
    })
    try {
      await client.connect()
      return client
    } catch (err) {
      await client.end().catch(() => {})
      if (isTransient(err) && Date.now() < deadline) {
        if (!waited) {
          log(`Waiting up to ${WAIT_FOR_SERVER_SECONDS}s for PostgreSQL at ${where()} (${err.code})...`)
          waited = true
        }
        await new Promise((resolve) => setTimeout(resolve, 3000))
        continue
      }
      throw new Explained(explain(err, user, database), { cause: err })
    }
  }
}

async function checkVersion(client) {
  const { rows } = await client.query(
    "SELECT current_setting('server_version_num')::int AS num, current_setting('server_version') AS version"
  )
  if (rows[0].num < MIN_PG_VERSION) {
    throw new Explained(
      `The server at ${where()} runs PostgreSQL ${rows[0].version}, but Wiki.js 3 needs PostgreSQL 17 or later.`
    )
  }
  return rows[0].version
}

// The admin connection only needs some database to log in to. `postgres` is
// the usual one, but a server's pg_hba.conf may not let the admin user into
// it, so the other likely candidates are tried before giving up on the first
// refusal.
async function connectAdmin() {
  const candidates = [...new Set(['postgres', 'template1', o.db_name])]
  let first
  for (const database of candidates) {
    try {
      return await connect(o.db_admin_user, o.db_admin_password ?? '', database)
    } catch (err) {
      first ??= err
      // Only "not allowed into / no such database" is worth another database.
      if (!(err.cause?.code === '28000' || err.cause?.code === '3D000') ||
          /role .* does not exist/i.test(err.cause?.message ?? '')) {
        throw err
      }
    }
  }
  throw first
}

// Creates the Wiki.js role and database when they are missing.
async function provision() {
  const admin = await connectAdmin()
  try {
    await checkVersion(admin)
    const id = (name) => admin.escapeIdentifier(name)

    const { rows: me } = await admin.query(
      'SELECT rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = current_user'
    )

    const { rowCount: roleExists } = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [
      o.db_user
    ])
    if (roleExists) {
      log(`Database user "${o.db_user}" already exists; left unchanged.`)
    } else {
      if (!me[0].rolsuper && !me[0].rolcreaterole) {
        throw new Explained(`"${o.db_admin_user}" is not allowed to create users (needs CREATEROLE or superuser).`)
      }
      await admin.query(
        `CREATE ROLE ${id(o.db_user)} LOGIN PASSWORD ${admin.escapeLiteral(o.db_pass)}`
      )
      log(`Created database user "${o.db_user}".`)
    }

    const { rowCount: dbExists } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      o.db_name
    ])
    if (dbExists) {
      log(`Database "${o.db_name}" already exists; left unchanged.`)
    } else {
      if (!me[0].rolsuper && !me[0].rolcreatedb) {
        throw new Explained(`"${o.db_admin_user}" is not allowed to create databases (needs CREATEDB or superuser).`)
      }
      // A non-superuser can only hand a new database to a role it is a member of.
      if (!me[0].rolsuper) {
        await admin.query(`GRANT ${id(o.db_user)} TO CURRENT_USER`)
      }
      await admin.query(`CREATE DATABASE ${id(o.db_name)} OWNER ${id(o.db_user)} ENCODING 'UTF8' TEMPLATE template0`)
      log(`Created database "${o.db_name}" owned by "${o.db_user}".`)
    }
  } catch (err) {
    if (err instanceof Explained) throw err
    throw new Explained(`Setting up the database as "${o.db_admin_user}" failed: ${err.message}`)
  } finally {
    await admin.end().catch(() => {})
  }
}

// Checks the connection Wiki.js will use, before Wiki.js tries it.
async function preflight() {
  const client = await connect(o.db_user, o.db_pass, o.db_name)
  try {
    const version = await checkVersion(client)
    const { rows } = await client.query(
      `SELECT
         has_database_privilege(current_user, current_database(), 'CREATE') AS can_create_schema,
         (SELECT has_schema_privilege(current_user, n.oid, 'CREATE')
            FROM pg_namespace n WHERE n.nspname = $1) AS can_use_schema`,
      [o.db_schema]
    )
    const { can_create_schema: canCreate, can_use_schema: canUse } = rows[0]
    if (canUse === false) {
      throw new Explained(
        `Schema "${o.db_schema}" exists in database "${o.db_name}", but user "${o.db_user}" cannot create tables in it. Make "${o.db_user}" its owner: ALTER SCHEMA ${client.escapeIdentifier(o.db_schema)} OWNER TO ${client.escapeIdentifier(o.db_user)};`
      )
    }
    if (canUse === null && !canCreate) {
      throw new Explained(
        `User "${o.db_user}" cannot create schema "${o.db_schema}" in database "${o.db_name}". Make "${o.db_user}" the database owner: ALTER DATABASE ${client.escapeIdentifier(o.db_name)} OWNER TO ${client.escapeIdentifier(o.db_user)};`
      )
    }
    log(`Connected to PostgreSQL ${version} at ${where()}, database "${o.db_name}", as "${o.db_user}".`)
  } catch (err) {
    if (err instanceof Explained) throw err
    throw new Explained(`Checking the database failed: ${err.message}`)
  } finally {
    await client.end().catch(() => {})
  }
}

for (const [key, label] of [
  ['db_host', 'Database host'],
  ['db_pass', 'Database password']
]) {
  if (!o[key]) fail(`The "${label}" option is not set. Fill it in on the app's Configuration tab.`)
}

try {
  if (o.db_admin_user) {
    log(`Checking the database user and database as "${o.db_admin_user}"...`)
    await provision()
  }
  await preflight()
} catch (err) {
  fail(err instanceof Explained ? err.message : err.stack)
}

if (o.db_admin_user) {
  log('Database is ready. You can now clear "Database admin user" and "Database admin password".')
}

const config = {
  port: 3000,
  bindIP: '0.0.0.0',
  db: {
    host: o.db_host,
    port: o.db_port,
    user: o.db_user,
    // Read by Wiki.js from DB_PASS_FILE instead, so no character in it is ever
    // taken for config syntax.
    pass: '',
    db: o.db_name,
    schema: o.db_schema,
    ssl: o.db_ssl,
    sslOptions: { auto: true }
  },
  logLevel: o.log_level,
  logFormat: 'default',
  offline: o.offline,
  dataPath,
  scheduler: { workers: 'auto' }
}

writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 })
writeFileSync(passPath, o.db_pass, { mode: 0o600 })
