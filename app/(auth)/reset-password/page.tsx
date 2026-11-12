import { Suspense } from "react";

import { ResetPasswordForm } from "@/components/PasswordForms";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Reset password · CampusSync",
  // Keep the token in the URL from leaking to other sites via the Referer header.
  referrer: "no-referrer" as const,
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
