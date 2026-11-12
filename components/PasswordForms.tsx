"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GraduationCap, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const PASSWORD_HINT = "At least 8 characters, with a letter and a number.";

async function postJson(url: string, payload: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.error || "Something went wrong. Please try again.";
  } catch {
    return "Could not reach the server. Check your connection and try again.";
  }
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">CampusSync</h1>
        </div>
        {children}
      </div>
    </div>
  );
}

function SubmitButton({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" className="w-full" disabled={loading}>
      {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {children}
    </Button>
  );
}

function BackToSignIn() {
  return (
    <p className="text-center text-sm">
      <Link href="/login" className="underline underline-offset-2">
        Back to sign in
      </Link>
    </p>
  );
}

// ---------------------------------------------------------------------------

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const problem = await postJson("/api/account/forgot-password", { email });
    setLoading(false);
    if (problem) setError(problem);
    else setSent(true);
  };

  return (
    <Shell>
      <Card>
        <CardHeader>
          <CardTitle>Forgot your password?</CardTitle>
          <CardDescription>
            Enter your account email and we will send you a link to choose a new
            password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {sent ? (
            <Alert>
              <AlertDescription>
                If an account exists for <strong>{email}</strong>, a reset link
                is on its way. It expires in 30 minutes. Check your spam folder
                if it does not arrive.
              </AlertDescription>
            </Alert>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@campus.edu"
                  required
                />
              </div>
              <SubmitButton loading={loading}>Send reset link</SubmitButton>
            </form>
          )}
          <BackToSignIn />
        </CardContent>
      </Card>
    </Shell>
  );
}

// ---------------------------------------------------------------------------

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setLoading(true);
    const problem = await postJson("/api/account/reset-password", { token, password });
    setLoading(false);
    if (problem) setError(problem);
    else setDone(true);
  };

  return (
    <Shell>
      <Card>
        <CardHeader>
          <CardTitle>Choose a new password</CardTitle>
          <CardDescription>{PASSWORD_HINT}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {done ? (
            <>
              <Alert>
                <AlertDescription>
                  Your password has been changed. You can sign in with it now.
                </AlertDescription>
              </Alert>
              <Button asChild className="w-full">
                <Link href="/login">Go to sign in</Link>
              </Button>
            </>
          ) : !token ? (
            <>
              <Alert variant="destructive">
                <AlertDescription>
                  This reset link is incomplete. Request a new one.
                </AlertDescription>
              </Alert>
              <Button asChild variant="outline" className="w-full">
                <Link href="/forgot-password">Request a new link</Link>
              </Button>
            </>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
              </div>
              <SubmitButton loading={loading}>Change password</SubmitButton>
              <p className="text-center text-sm">
                <Link href="/forgot-password" className="underline underline-offset-2">
                  Request a new link
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </Shell>
  );
}

// ---------------------------------------------------------------------------

export function ChangePasswordForm({
  homeHref,
  forced = false,
}: {
  homeHref: string;
  /** The account is on a temporary password and must change it to continue. */
  forced?: boolean;
}) {
  const [current, setCurrent] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two new passwords do not match.");
      return;
    }
    setLoading(true);
    const problem = await postJson("/api/account/change-password", {
      currentPassword: current,
      newPassword: password,
    });
    setLoading(false);
    if (problem) {
      setError(problem);
      return;
    }
    if (forced) {
      // Full navigation so the refreshed session cookie is picked up. If the
      // refresh did not take, the user lands on sign-in and uses the new password.
      window.location.href = homeHref;
      return;
    }
    setCurrent("");
    setPassword("");
    setConfirm("");
    setDone(true);
  };

  return (
    <Shell>
      <Card>
        <CardHeader>
          <CardTitle>{forced ? "Choose your own password" : "Change password"}</CardTitle>
          <CardDescription>{PASSWORD_HINT}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {forced && (
            <Alert>
              <AlertDescription>
                Your account is using a temporary password. Choose a new one to
                continue.
              </AlertDescription>
            </Alert>
          )}
          {done && (
            <Alert>
              <AlertDescription>Your password has been changed.</AlertDescription>
            </Alert>
          )}
          <form onSubmit={onSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
            <SubmitButton loading={loading}>Change password</SubmitButton>
          </form>
          {!forced && (
            <p className="text-center text-sm">
              <Link href={homeHref} className="underline underline-offset-2">
                Back
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
    </Shell>
  );
}
