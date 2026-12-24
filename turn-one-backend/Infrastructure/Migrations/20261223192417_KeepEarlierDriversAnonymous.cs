using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class KeepEarlierDriversAnonymous : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Drivers from before the public leaderboards recorded their laps when nobody else could see them, so
            // they start without a name. They can show it in Settings. 0 = Public, the default; 1 = Anonymous.
            migrationBuilder.Sql("""UPDATE "SimUsers" SET "LeaderboardVisibility" = 1 WHERE "LeaderboardVisibility" = 0;""");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Who had chosen to be anonymous isn't known any more, so nobody is given their name back.
        }
    }
}
