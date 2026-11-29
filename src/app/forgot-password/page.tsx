import { PasswordRecoveryForm } from "@/features/auth/password-recovery-form";
import { auth } from "@/server/auth";
import { passwordResetEmailEnabled } from "@/server/auth/password-reset-email";

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return <PasswordRecoveryForm mode="request" available={Boolean(auth) && passwordResetEmailEnabled} />;
}
