import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/PasswordForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Change password · CampusSync" };

export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/account/password");

  return (
    <ChangePasswordForm
      forced={session.user.mustChangePassword}
      homeHref={session.user.role === "STUDENT" ? "/student" : "/dashboard"}
    />
  );
}
