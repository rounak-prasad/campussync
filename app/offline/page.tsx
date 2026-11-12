// Phase 7 §3 — the offline fallback shown by the service worker when a
// navigation can't reach the network and isn't cached.
export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-semibold">You&apos;re offline</h1>
      <p className="text-muted-foreground max-w-sm">
        CampusSync can&apos;t reach the network right now. Cached pages still work — reconnect to
        load fresh notices, requests and rules.
      </p>
    </div>
  );
}
