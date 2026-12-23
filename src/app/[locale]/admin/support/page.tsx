import { setRequestLocale } from "next-intl/server";
import { AdminSupportDesk } from "@/components/admin/AdminSupportDesk";
import { AnnouncementForm } from "@/components/admin/AnnouncementForm";

export default async function AdminSupportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <div className="flex flex-col gap-5">
      <AdminSupportDesk />
      <AnnouncementForm />
    </div>
  );
}
