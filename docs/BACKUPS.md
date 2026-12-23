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

Each kind is counted apart, so bringing one in never pushes out one made here:

| Kind | Kept |
|---|---|
| made here | the newest 5 (`Backup__Keep`). Incomplete ones count too, but the newest complete one is never pushed out (one with all three parts is preferred) |
| uploaded and copied, together | the newest 3 |
| made just before a restore | the newest 2 |

A backup isn't started when there clearly isn't room for it (a rough estimate plus 1 GB). A part that takes longer than
the time limit is stopped and marked as failed.

This assumes one API instance: a second one starting on the same folder marks a running backup as interrupted.

## Making and downloading one

1. In the admin panel, start a backup and wait until it is ready. One is made at a time.
2. Choose Download and type your password again. The link works once, for 60 seconds.
   An account can try the password 10 times in 10 minutes. An admin's email address can't be changed from the profile
   page, because a password can be reset through it.

## Uploading a backup file

A backup that was downloaded, from this server or another one, can be sent back into the list. Nothing changes in Turn
One until it is restored. The file goes in pieces of 16 MB, so a proxy that limits the size of a request doesn't get in
the way, and a piece that fails is sent again. An unfinished upload is removed after 24 hours, when another one starts,
and when the server restarts.

After the last piece the file is checked, and deleted if any of this is not so:

- it is a zip holding only what a backup holds, and every file matches `manifest.json` in size and SHA-256;
- the files under `uploads/` are pictures (.jpg, .jpeg, .png, .gif, .webp), by name and by content;
- the dump can be read and is a Turn One database.

A dump made by a newer Turn One is kept but can't be restored until this server is updated. A backup is SQL that runs
when it is restored: upload only files you know the origin of.

## Copying another database

The admin panel can copy another Turn One PostgreSQL database, and its InfluxDB, into the list: give the address and the
credentials, and your own password. The other server is only read, and nothing changes here until the copy is restored.
The credentials are used for that one request and are not stored or logged. A read-only account is enough for
PostgreSQL if it may read every table and sequence; InfluxDB needs the operator token. Uploaded files are not part of a copy, since
they are on the other server's disk and not in its database.

Use SSL `require` when the database is reached over a network that isn't private. It encrypts the connection but does
not check who is at the other end.

## Settings

| Setting | Default | |
|---|---|---|
| `Backup__Directory` | `<content root>/backups` (`/app/backups` in the image) | never under `wwwroot` |
| `BACKUP_KEEP` (or `Backup__Keep`) | `5` | |
| `Backup__PartTimeoutMinutes` | `120` | per part |
| `Backup__PgToolsDirectories` | the image's 16, 17 and 18 | folders separated by `;`, each with one major version's tools |
| `Backup__PgDumpPath` | `pg_dump` | used when no folders are given; `pg_restore` is taken from beside it |
| `Backup__InfluxPath` | `influx` | the InfluxDB 2 CLI |

PostgreSQL and InfluxDB are reached with the API's own `ConnectionStrings:DefaultConnection`, `InfluxDB:Url` and
`InfluxDB:Token`. The token has to be an operator token.

## Restoring from the panel

Restores a backup from the list into the running server. It **replaces** the chosen parts (database, raw data, files).
It asks for your password again (same limit as downloading) and, unless you turn it off, first makes a backup of what is
there now. If the restore then fails with nothing changed, that backup is removed again: it holds what is there anyway.

What happens:

1. The safety backup, then the file is checked against its manifest. A dump from a newer Turn One is refused.
2. Raw data and files are laid out beside the current ones. Turn One is still open.
3. Turn One closes: every request gets 503 with `Retry-After`, telemetry sockets are cut (Turn One Link keeps its laps
   and tries again), background work waits. The health checks and the restore's own status keep answering.
4. The old database is moved into a schema of its own (`t1_before_<id>`), the dump goes into `public`, the row counts
   are compared with the manifest, and the steps a server takes at start run (migrations, catalog, trivia).
5. The InfluxDB buckets and the files are switched. Buckets the backup doesn't have stay as they are.
6. The restore is made final by renaming that schema to `t1_old_<id>`, in one statement. Turn One opens and the old
   data is removed.

If anything fails before that last step, everything is put back as it was. If the server dies in the middle, the next
start puts it back before it does anything else. The database itself says which it is: `t1_before_*` is put back,
`t1_old_*` is removed, never the other way round. If it can't be put back, Turn One stays closed (or, for the database,
doesn't start) and the log says why. With InfluxDB out of reach it keeps trying by itself.

Afterwards:

- Everybody signs in again, you too. You keep your email address, password and admin role, also when the backup doesn't
  have your account.
- Turn One Link has to be signed in again on every computer: its keys change every time they are renewed, so the ones in
  the backup are old. Laps it has not sent yet are kept.
- What was switched off since the backup was made is back: old passwords, overlay links and devices.
- Settings and secrets are not part of a backup and don't change.

There has to be free disk space for the unpacked dump and raw data next to the backups, and for the files on the uploads
volume, plus 256 MB. While it runs the database holds both the old and the new data, and InfluxDB both sets of buckets,
so those servers need the room too.

**Only restore a file you trust.** A database dump can carry code of its own, which then runs with the rights of the
database user. The check of an uploaded file finds damage and files that don't belong, not intent.

Don't deploy while a restore runs. A server that starts meanwhile waits up to ten minutes for it, and then doesn't start.

It needs a database user that may create a schema in the database and owns what is in `public`.
How the last restore went is kept in `restore-job.json` beside the backups; `restore-tokens` there holds the moment
before which sign-ins no longer count. Keep both.

## Restoring by hand

For a new or broken server. Unzip the file into an empty folder and run the commands from it. Stop the API first.

### PostgreSQL

`pg_restore` has to be **the same major version as the `pg_dump` that made the file, or newer**. An older one can't read
the file at all. `RESTORE.txt` and `manifest.json` in the backup say which version made it. The API dumps a database with
the tools of its own major version (the Docker image has 16, 17 and 18, in `/usr/libexec/postgresqlNN/`), and plain
`pg_restore` in the image is the newest.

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
docker compose -f docker-compose.influxdb.yml cp influx influxdb:/tmp/influx-restore
docker compose -f docker-compose.influxdb.yml exec influxdb influx restore /tmp/influx-restore --full --token <operator token of this server>
```

After it, the server's tokens are the ones from the backup: `INFLUXDB_TOKEN` has to match them.

To move the raw data to another InfluxDB while both run, in a terminal of the new one:

```bash
influx backup /tmp/move --host http://<the old one>:8086 --token <its operator token>
influx restore /tmp/move --full --token <operator token of the new one> && rm -r /tmp/move
```

### Uploaded files

```bash
docker compose cp uploads/. api:/app/wwwroot/uploads/
```

Without Docker, copy the contents of `uploads/` into `API/wwwroot/uploads`.
