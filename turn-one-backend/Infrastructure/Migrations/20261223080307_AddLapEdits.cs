using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddLapEdits : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BeforeEdit",
                table: "TelemetryLaps",
                type: "jsonb",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "EditedAt",
                table: "TelemetryLaps",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "EditedByUserId",
                table: "TelemetryLaps",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "NoRawDataAt",
                table: "TelemetryLaps",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BeforeEdit",
                table: "TelemetryLaps");

            migrationBuilder.DropColumn(
                name: "EditedAt",
                table: "TelemetryLaps");

            migrationBuilder.DropColumn(
                name: "EditedByUserId",
                table: "TelemetryLaps");

            migrationBuilder.DropColumn(
                name: "NoRawDataAt",
                table: "TelemetryLaps");
        }
    }
}
