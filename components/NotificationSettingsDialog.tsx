"use client";

import * as React from "react";
import {
  BellRing,
  CheckCircle2,
  Loader2,
  Moon,
  Phone,
  Smartphone,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";

const CHANNEL_OPTS = [
  { id: "IN_APP", label: "In-App Feed (Always enabled)", locked: true },
  { id: "EMAIL", label: "Email Alerts", locked: false },
  { id: "PUSH", label: "Browser / PWA Web Push", locked: false },
  { id: "SMS", label: "SMS Text Messages (High-stakes)", locked: false },
  { id: "WHATSAPP", label: "WhatsApp Alerts (High-stakes)", locked: false },
] as const;

export function NotificationSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Preferences state
  const [channels, setChannels] = React.useState<string[]>(["IN_APP", "EMAIL"]);
  const [quietStart, setQuietStart] = React.useState<string>("");
  const [quietEnd, setQuietEnd] = React.useState<string>("");

  // Phone OTP state
  const [phone, setPhone] = React.useState("");
  const [phoneVerified, setPhoneVerified] = React.useState(false);
  const [pendingOtp, setPendingOtp] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    Promise.all([
      fetch("/api/notifications/preferences").then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/me/phone").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([prefData, phoneData]) => {
        if (!active) return;
        if (prefData) {
          setChannels(
            Array.isArray(prefData.channels)
              ? prefData.channels
              : ["IN_APP", "EMAIL"]
          );
          setQuietStart(
            prefData.quietStart != null ? String(prefData.quietStart) : ""
          );
          setQuietEnd(
            prefData.quietEnd != null ? String(prefData.quietEnd) : ""
          );
        }
        if (phoneData) {
          setPhone(phoneData.phone ?? "");
          setPhoneVerified(Boolean(phoneData.phoneVerified));
          setPendingOtp(Boolean(phoneData.pendingVerification));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const toggleChannel = (id: string) => {
    if (id === "IN_APP") return;
    setChannels((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const subscribeWebPush = async () => {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        toast({
          title: "Web Push is not supported in this browser",
          variant: "destructive",
        });
        return;
      }
      const keyRes = await fetch("/api/push/subscribe");
      const { vapidPublicKey } = await keyRes.json();
      if (!vapidPublicKey) {
        toast({
          title: "VAPID keys not configured on server",
          description:
            "Web Push preference is saved and will activate once VAPID keys are set.",
        });
        if (!channels.includes("PUSH")) setChannels((p) => [...p, "PUSH"]);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidPublicKey,
      });
      const json = sub.toJSON();
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
      });
      if (!channels.includes("PUSH")) setChannels((p) => [...p, "PUSH"]);
      toast({ title: "Subscribed this device to Web Push" });
    } catch (err) {
      toast({
        title: "Could not enable Web Push",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    }
  };

  const sendOtp = async () => {
    if (!phone.trim()) {
      toast({
        title: "Enter a phone number in E.164 format (+91...)",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/me/phone", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send OTP");

      setPhoneVerified(false);
      setPendingOtp(true);
      toast({
        title: data.sent
          ? "Verification code sent via SMS"
          : "Verification code generated (check server console in dev mode)",
      });
    } catch (err) {
      toast({
        title: "Could not send code",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    if (!otpCode.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/me/phone/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: otpCode.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Invalid code");

      setPhoneVerified(true);
      setPendingOtp(false);
      setOtpCode("");
      toast({ title: "Phone verified for SMS & WhatsApp alerts" });
    } catch (err) {
      toast({
        title: "Verification failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const savePreferences = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels,
          quietStart: quietStart !== "" ? Number(quietStart) : null,
          quietEnd: quietEnd !== "" ? Number(quietEnd) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save preferences");

      toast({ title: "Notification preferences saved" });
      onOpenChange(false);
    } catch (err) {
      toast({
        title: "Could not save preferences",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellRing className="h-5 w-5" />
            Multi-Channel Notification Settings
          </DialogTitle>
          <DialogDescription>
            High-stakes events (new binding rules, urgent cohort notices, ticket
            resolutions, and SLA breaches) route to your opted-in channels.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading your preferences…
          </div>
        ) : (
          <div className="space-y-5">
            {/* Channels */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold">
                Delivery Channels
              </Label>
              <div className="space-y-2 rounded-md border p-3">
                {CHANNEL_OPTS.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ch.locked || channels.includes(ch.id)}
                        disabled={ch.locked}
                        onChange={() => toggleChannel(ch.id)}
                        className="h-4 w-4"
                      />
                      <span>{ch.label}</span>
                    </label>
                    {ch.id === "PUSH" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={subscribeWebPush}
                      >
                        <Smartphone className="mr-1 h-3.5 w-3.5" />
                        Enable on Device
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Phone Verification (for SMS / WhatsApp) */}
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5 text-sm font-semibold">
                  <Phone className="h-4 w-4" />
                  Verified Phone (for SMS &amp; WhatsApp)
                </Label>
                {phoneVerified ? (
                  <Badge className="bg-emerald-600 text-white">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    Verified
                  </Badge>
                ) : (
                  <Badge variant="outline">Unverified</Badge>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="+919876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={sendOtp}
                  disabled={busy}
                >
                  Send OTP
                </Button>
              </div>
              {pendingOtp && !phoneVerified && (
                <div className="flex gap-2 pt-2">
                  <Input
                    placeholder="6-digit OTP code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                  />
                  <Button type="button" onClick={verifyOtp} disabled={busy}>
                    Verify Code
                  </Button>
                </div>
              )}
            </div>

            {/* Quiet Hours */}
            <div className="space-y-2 rounded-md border p-3">
              <Label className="flex items-center gap-1.5 text-sm font-semibold">
                <Moon className="h-4 w-4" />
                Quiet Hours (mutes Push, SMS &amp; WhatsApp)
              </Label>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    Start Hour (0–23)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={23}
                    placeholder="22 (10 PM)"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    End Hour (0–23)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={23}
                    placeholder="7 (7 AM)"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button onClick={savePreferences} disabled={busy || loading}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Preferences
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
