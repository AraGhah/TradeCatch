"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AdminNav } from "@/components/admin/AdminNav";
import { SessionKeeper } from "@/components/app/SessionKeeper";
import { AccountFooter, BrandHeader, useLogout } from "@/components/app/shell-parts";
import { LogoMark } from "@/components/BrandLockup";
import { Sidebar, SidebarBody } from "@/components/ui/sidebar";
import { usePathname } from "@/i18n/navigation";
import type { AdminRole } from "@/lib/admin-rbac";

const PINNED_QUERY = "(min-width: 1024px)";
function subscribePinned(onChange: () => void) {
  const media = window.matchMedia(PINNED_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
/** Wide screens keep the menu open; between a phone and that it is an icon rail that opens on hover or focus. */
function usePinned() {
  return useSyncExternalStore(
    subscribePinned,
    () => window.matchMedia(PINNED_QUERY).matches,
    () => true,
  );
}

/**
 * The admin console's frame: the same sidebar, brand and account footer as the
 * contractor workspace (AppShell), with the console's own menu.
 */
export function AdminShell({
  children,
  userName,
  role,
  locale,
  accessExpiresAt,
}: {
  children: ReactNode;
  userName: string;
  role: AdminRole;
  locale: "en" | "fr";
  accessExpiresAt?: number;
}) {
  const t = useTranslations("admin.platform");
  const tNav = useTranslations("app.nav");
  const pathname = usePathname();
  const pinned = usePinned();
  const logout = useLogout(locale);
  const [open, setOpen] = useState(false);

  // Close the mobile drawer after the route changes.
  const [menuPath, setMenuPath] = useState(pathname);
  if (pathname !== menuPath) {
    setMenuPath(pathname);
    setOpen(false);
  }

  return (
    <div className="flex min-h-screen w-full flex-1 flex-col bg-paper font-cabinet md:flex-row">
      <Sidebar open={open} setOpen={setOpen} animate={!pinned}>
        <SidebarBody
          className="justify-between gap-4"
          openMenuLabel={t("navMenu")}
          closeMenuLabel={tNav("closeMenu")}
          mobileLeading={
            <div className="flex min-w-0 items-center gap-2">
              <LogoMark className="h-8 w-8 rounded-[9px]" />
              <p className="truncate text-sm font-semibold text-heading">
                TradeCatch Admin
              </p>
            </div>
          }
        >
          <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
            <BrandHeader href="/admin" label="TradeCatch Admin" />
            <AdminNav />
          </div>
          <AccountFooter
            userName={userName}
            detail={t(`roles.${role}`)}
            onLogout={logout.run}
            logoutPending={logout.pending}
            logoutLabel={tNav("logout")}
            loggingOutLabel={tNav("loggingOut")}
          />
        </SidebarBody>
      </Sidebar>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto w-full min-w-0 max-w-[1240px] flex-1 px-4 py-5 sm:px-6 md:px-8 md:py-8">
          <SessionKeeper accessExpiresAt={accessExpiresAt} locale={locale} />
          {children}
        </div>
      </div>
    </div>
  );
}
