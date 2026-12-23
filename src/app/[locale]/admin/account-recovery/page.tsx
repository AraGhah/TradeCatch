import { setRequestLocale } from "next-intl/server";
import { AdminAccountRecovery } from "@/components/admin/AdminAccountRecovery";

export const dynamic = "force-dynamic";

export default async function AdminAccountRecoveryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AdminAccountRecovery />;
}
