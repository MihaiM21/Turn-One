namespace Infrastructure.Services;

public static class Passwords
{
    /// <summary>For asking the password again before something that matters.</summary>
    public static bool Match(string? given, string hash)
    {
        if (string.IsNullOrEmpty(given)) return false;
        try { return BCrypt.Net.BCrypt.Verify(given, hash); }
        catch (BCrypt.Net.SaltParseException) { return false; }
    }
}
