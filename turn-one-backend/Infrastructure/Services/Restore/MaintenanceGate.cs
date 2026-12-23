namespace Infrastructure.Services.Restore;

/// <summary>
/// Closes Turn One while its data is replaced: requests are turned away, running ones are let finish
/// or cut, and background work waits.
/// </summary>
public sealed class MaintenanceGate
{
    private readonly object _lock = new();
    private readonly HashSet<Request> _requests = new();
    private int _work;
    private bool _closed;
    private long _generation;
    private TaskCompletionSource _opened = Completed();
    private CancellationTokenSource _closing = new();

    public bool IsClosed { get { lock (_lock) return _closed; } }

    /// <summary>Goes up each time the data was replaced: work queued before that is for data that is gone.</summary>
    public long Generation { get { lock (_lock) return _generation; } }

    /// <summary>Cancelled when Turn One closes.</summary>
    public CancellationToken Closing { get { lock (_lock) return _closing.Token; } }

    public int ActiveRequests { get { lock (_lock) return _requests.Count; } }
    public int ActiveWork { get { lock (_lock) return _work; } }

    /// <summary>Null while closed.</summary>
    public Request? TryEnterRequest(Action abort, bool isLongLived)
    {
        lock (_lock)
        {
            if (_closed) return null;
            var request = new Request(this, abort, isLongLived);
            _requests.Add(request);
            return request;
        }
    }

    /// <summary>For one unit of background work. Waits while closed.</summary>
    public async Task<IDisposable> EnterWorkAsync(CancellationToken ct)
    {
        while (true)
        {
            Task opened;
            lock (_lock)
            {
                if (!_closed)
                {
                    _work++;
                    return new Work(this);
                }
                opened = _opened.Task;
            }
            await opened.WaitAsync(ct);
        }
    }

    public void Close()
    {
        CancellationTokenSource closing;
        lock (_lock)
        {
            if (_closed) return;
            _closed = true;
            _opened = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            closing = _closing;
        }
        closing.Cancel();
    }

    /// <summary>Closes and waits until nothing is running. False when background work didn't finish in time.</summary>
    public async Task<bool> CloseAsync(TimeSpan requestGrace, TimeSpan workLimit, CancellationToken ct)
    {
        Close();
        // Sockets never end on their own.
        Abort(r => r.IsLongLived);
        await WaitAsync(() => ActiveRequests == 0, requestGrace, ct);
        Abort(_ => true);
        var quiet = await WaitAsync(() => ActiveRequests == 0, requestGrace, ct);
        return await WaitAsync(() => ActiveWork == 0, workLimit, ct) && quiet;
    }

    public void Open(bool dataReplaced)
    {
        TaskCompletionSource opened;
        lock (_lock)
        {
            if (dataReplaced) _generation++;
            if (!_closed) return;
            _closed = false;
            _closing = new CancellationTokenSource();
            opened = _opened;
        }
        opened.TrySetResult();
    }

    private void Abort(Func<Request, bool> which)
    {
        Request[] running;
        lock (_lock) running = _requests.Where(which).ToArray();
        foreach (var request in running) request.Abort();
    }

    private static async Task<bool> WaitAsync(Func<bool> done, TimeSpan limit, CancellationToken ct)
    {
        var until = DateTime.UtcNow + limit;
        while (!done())
        {
            if (DateTime.UtcNow >= until) return false;
            await Task.Delay(50, ct);
        }
        return true;
    }

    private static TaskCompletionSource Completed()
    {
        var source = new TaskCompletionSource();
        source.SetResult();
        return source;
    }

    public sealed class Request : IDisposable
    {
        private readonly MaintenanceGate _gate;
        private readonly Action _abort;
        private bool _done;

        internal Request(MaintenanceGate gate, Action abort, bool isLongLived)
        {
            _gate = gate;
            _abort = abort;
            IsLongLived = isLongLived;
        }

        public bool IsLongLived { get; }
        public bool WasAborted { get; private set; }

        internal void Abort()
        {
            // The same lock as Dispose: a finished request's context is reused for another one.
            lock (this)
            {
                if (_done || WasAborted) return;
                WasAborted = true;
                _abort();
            }
        }

        public void Dispose()
        {
            lock (this) _done = true;
            lock (_gate._lock) _gate._requests.Remove(this);
        }
    }

    private sealed class Work : IDisposable
    {
        private MaintenanceGate? _gate;

        public Work(MaintenanceGate gate) => _gate = gate;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _gate, null) is not { } gate) return;
            lock (gate._lock) gate._work--;
        }
    }
}
