using System.ComponentModel;
using System.Diagnostics;
using System.Text;

namespace Infrastructure.Services.Backups;

/// <summary>Secrets go in <see cref="Environment"/>; arguments can be read by anyone who can list processes.</summary>
public sealed record ToolCall(string FileName, IReadOnlyList<string> Arguments, IReadOnlyDictionary<string, string> Environment)
{
    /// <summary>Written to standard input. The tool may stop reading before the end.</summary>
    public Func<Stream, CancellationToken, Task>? Input { get; init; }
}

public sealed record ToolResult(int ExitCode, string Output, string Error);

public sealed class ToolMissingException : Exception
{
    public ToolMissingException(string fileName, Exception inner) : base($"{fileName} could not be started.", inner) { }
}

public interface IToolRunner
{
    /// <summary>Standard output goes to <paramref name="output"/> when given, else into the result.</summary>
    Task<ToolResult> RunAsync(ToolCall call, Stream? output, CancellationToken ct);
}

public sealed class ProcessToolRunner : IToolRunner
{
    private const int KeptChars = 32 * 1024;

    public async Task<ToolResult> RunAsync(ToolCall call, Stream? output, CancellationToken ct)
    {
        var start = new ProcessStartInfo(call.FileName)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        foreach (var argument in call.Arguments) start.ArgumentList.Add(argument);
        foreach (var (name, value) in call.Environment) start.Environment[name] = value;

        using var process = new Process { StartInfo = start };
        try
        {
            process.Start();
        }
        catch (Win32Exception ex)
        {
            throw new ToolMissingException(call.FileName, ex);
        }

        try
        {
            var error = ReadTailAsync(process.StandardError, ct);
            var input = FeedAsync(call, process.StandardInput, ct);
            var text = "";
            if (output != null) await process.StandardOutput.BaseStream.CopyToAsync(output, ct);
            else text = await ReadTailAsync(process.StandardOutput, ct);
            await process.WaitForExitAsync(ct);
            await input;
            return new ToolResult(process.ExitCode, text, await error);
        }
        catch
        {
            try { process.Kill(entireProcessTree: true); process.WaitForExit(5000); }
            catch (InvalidOperationException) { }
            throw;
        }
    }

    private static async Task FeedAsync(ToolCall call, StreamWriter standardInput, CancellationToken ct)
    {
        try
        {
            if (call.Input != null) await call.Input(standardInput.BaseStream, ct);
            standardInput.Close();
        }
        catch (IOException) { } // the tool closed its end: it has read what it needed, or its exit code says why not
    }

    private static async Task<string> ReadTailAsync(StreamReader reader, CancellationToken ct)
    {
        var kept = new StringBuilder();
        var buffer = new char[4096];
        int read;
        while ((read = await reader.ReadAsync(buffer.AsMemory(), ct)) > 0)
        {
            kept.Append(buffer, 0, read);
            if (kept.Length > KeptChars) kept.Remove(0, kept.Length - KeptChars);
        }
        return kept.ToString();
    }
}
