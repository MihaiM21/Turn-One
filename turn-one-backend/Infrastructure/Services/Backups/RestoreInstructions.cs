using Application.DTOs;

namespace Infrastructure.Services.Backups;

public static class RestoreInstructions
{
    public static string Write(BackupDto backup, string? pgDumpVersion)
    {
        bool Has(string id) => backup.Parts.Any(p => p.Id == id && p.State == BackupStates.Done);
        var major = pgDumpVersion?.Split('.')[0];
        var made = pgDumpVersion == null
            ? "pg_restore has to be the same major version as the pg_dump that made the file, or newer."
            : $"pg_dump {pgDumpVersion} made this file: pg_restore has to be major version {major} (the same) or newer.";

        var text = new List<string>
        {
            $"Turn One backup {backup.Id}",
            "",
            "This archive holds personal data (accounts, e-mail addresses, password hashes).",
            "Keep it private and delete copies you no longer need.",
            "",
            "Unzip it into an empty folder and run the commands from that folder.",
            "manifest.json lists what is inside, with the size and SHA-256 of every file.",
        };

        if (Has(BackupPartIds.Postgres))
            text.AddRange(new[]
            {
                "",
                "PostgreSQL (postgres.dump)",
                made,
                "An older pg_restore can't read the file at all.",
                "",
                "This always works: the pg_restore inside the API container has the right tools.",
                "With Docker Compose, with the database password in PGPASSWORD:",
                "",
                "  docker compose run --rm --no-deps -T -e PGPASSWORD --entrypoint createdb api -h <host> -U <user> turnone_restored",
                "  docker compose run --rm --no-deps -T -e PGPASSWORD --entrypoint pg_restore api -h <host> -U <user> --no-owner --no-privileges -d turnone_restored < postgres.dump",
                "",
                "Or with tools installed on your own machine, into a new, empty database:",
                "",
                "  createdb -h <host> -U <user> turnone_restored",
                "  pg_restore -h <host> -U <user> --no-owner --no-privileges -d turnone_restored postgres.dump",
                "",
                "Restoring into a server older than the tools can print warnings about settings it doesn't know",
                "(such as transaction_timeout). Those are harmless; read any other error.",
                "Check the result, then point the server's connection string (DATABASE_URL) at it.",
            });

        if (Has(BackupPartIds.Influx))
            text.AddRange(new[]
            {
                "",
                "InfluxDB (folder influx)",
                "Needs the influx tool and the operator token of the server you restore into.",
                "--full replaces everything on that server, its tokens included, with what is in the backup.",
                "",
                "  influx restore influx --full --host http://localhost:8086 --token <operator token>",
            });

        if (Has(BackupPartIds.Uploads))
            text.AddRange(new[]
            {
                "",
                "Uploaded files (folder uploads)",
                "Copy the contents into the API's wwwroot/uploads folder. With Docker Compose:",
                "",
                "  docker compose cp uploads/. api:/app/wwwroot/uploads/",
            });

        text.Add("");
        text.Add("Not in here: the server's settings and secrets, and F1 data, which another service holds.");
        var missing = backup.Parts.Where(p => p.State != BackupStates.Done).Select(p => p.Id).ToList();
        if (missing.Count > 0) text.Add($"Not in this backup: {string.Join(", ", missing)}.");
        return string.Join("\n", text) + "\n";
    }
}
