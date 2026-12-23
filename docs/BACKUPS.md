# Backups

An admin can back up every database and the uploaded files from the admin panel (API: `/api/admin/backups`).

**A backup is personal data.** It holds every account, e-mail address and password hash. Keep it somewhere private, never
send it over a public link, and delete copies you no longer need.

## What is in one

One zip per backup:

| In the zip | What it is |
|---|---|
| `postgres.dump` | the whole PostgreSQL database (`pg_dump --format=custom`, without owners and privileges) |
| `influx/` | the whole InfluxDB instance, as `influx backup` writes it |
| `uploads/` | the files uploaded through the API (`wwwroot/uploads`) |
| `manifest.json` | versions, rows per table, size and SHA-256 of every file, and what is missing and why |
| `RESTORE.txt` | the restore commands for this backup |

A part that can't be backed up doesn't stop the others: the backup is then ready but **not complete**, and both the
panel and `manifest.json` say what is missing.

**Not in it:** the server's settings and secrets (environment variables, JWT key, tokens), F1 data (it lives in another
service), logs, and caches.

## Where it is kept

- In the Docker image: `/app/backups`, the `api-backups` volume.
- Elsewhere: `turn-one-backend/API/backups` (ignored by git).

A backup on the same server is no help if the server is lost. Download it and keep a copy somewhere else.

The newest 5 successful backups are kept and older ones are deleted. Backups that are not complete count too, but the
newest complete one is never pushed out by them (one with all three parts is preferred).

A backup isn't started when there clearly isn't room for it (a rough estimate plus 1 GB). A part that takes longer than
the time limit is stopped and marked as failed.

This assumes one API instance: a second one starting on the same folder marks a running backup as interrupted.

## Making and downloading one

1. In the admin panel, start a backup and wait until it is ready. One is made at a time.
2. Choose Download and type your password again. The link works once, for 60 seconds.
   An account can try the password 10 times in 10 minutes. An admin's email address can't be changed from the profile
   page, because a password can be reset through it.

## Settings

| Setting | Default | |
|---|---|---|
| `Backup__Directory` | `<content root>/backups` (`/app/backups` in the image) | never under `wwwroot` |
| `Backup__Keep` | `5` | `BACKUP_KEEP` with Docker Compose |
| `Backup__PartTimeoutMinutes` | `120` | per part |
| `Backup__PgDumpPath` | `pg_dump` | major version at least the server's |
| `Backup__InfluxPath` | `influx` | the InfluxDB 2 CLI |

PostgreSQL and InfluxDB are reached with the API's own `ConnectionStrings:DefaultConnection`, `InfluxDB:Url` and
`InfluxDB:Token`. The token has to be an operator token.

## Restoring

Unzip the file into an empty folder and run the commands from it. Stop the API first.

### PostgreSQL

`pg_restore` has to be **the same major version as the `pg_dump` that made the file, or newer**. An older one can't read
the file at all. `RESTORE.txt` and `manifest.json` in the backup say which version made it; the Docker image uses 18.

The way that always works is the `pg_restore` inside the API container, which has the right tools. It reads the dump
from standard input, and it works with the API stopped. With the database password in `PGPASSWORD`:

```bash
docker compose run --rm --no-deps -T -e PGPASSWORD --entrypoint createdb api -h <host> -U <user> turnone_restored
docker compose run --rm --no-deps -T -e PGPASSWORD --entrypoint pg_restore api \
  -h <host> -U <user> --no-owner --no-privileges -d turnone_restored < postgres.dump
```

With new enough tools on your own machine:

```bash
createdb -h <host> -U <user> turnone_restored
pg_restore -h <host> -U <user> --no-owner --no-privileges -d turnone_restored postgres.dump
```

Restoring into a server older than the tools can print warnings about settings that server doesn't know (such as
`transaction_timeout`). Those are harmless; read any other error. Then compare a few row counts with `manifest.json`
and point `DATABASE_URL` at the new database.

### InfluxDB

`--full` replaces everything on the target server, its tokens included, so use an empty one and try it there first.

```bash
docker compose cp influx influxdb:/tmp/influx-restore
docker compose exec influxdb influx restore /tmp/influx-restore --full --token <operator token of this server>
```

After it, the server's tokens are the ones from the backup: `INFLUXDB_TOKEN` has to match them.

### Uploaded files

```bash
docker compose cp uploads/. api:/app/wwwroot/uploads/
```

Without Docker, copy the contents of `uploads/` into `API/wwwroot/uploads`.
