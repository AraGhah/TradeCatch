import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { AdminMfaGate } from "@/components/admin/AdminMfaGate";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminTokenGate } from "@/components/admin/AdminTokenGate";
import { FullMessagesProvider } from "@/components/FullMessagesProvider";
import { readMatchingAdminJwt } from "@/lib/admin-auth";
import { adminRoleOf } from "@/product/saas/platform-admin";
import { requireTenantContext } from "@/product/saas/tenant";
import { getSecurityService } from "@/product/security/runtime";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const auth = await requireTenantContext();
  if (!auth.ok) {
    redirect(locale === "fr" ? "/fr/connexion" : "/login");
  }
  const role = adminRoleOf(auth.ctx.user);
  if (!role) {
    redirect(locale === "fr" ? "/fr/app" : "/app");
  }
  const mfaState = await getSecurityService().mfaState(
    auth.ctx.user.id,
    auth.ctx.session.id,
  );
  const verified = mfaState === "verified";
  let tokenReady = false;
  if (verified) {
    tokenReady = Boolean(
      await readMatchingAdminJwt(
        auth.ctx.user.id,
        auth.ctx.session.id,
        15 * 60 * 1000,
      ),
    );
  }

  return (
    <FullMessagesProvider>
      <AdminShell
        userName={auth.ctx.user.name}
        role={role}
        locale={locale === "fr" ? "fr" : "en"}
        accessExpiresAt={auth.ctx.accessExpiresAt}
      >
        {!verified ? (
          <AdminMfaGate
            organizationId={auth.ctx.organization.id}
            state={mfaState}
          />
        ) : tokenReady ? (
          children
        ) : (
          <AdminTokenGate />
        )}
      </AdminShell>
    </FullMessagesProvider>
  );
}
