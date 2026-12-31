"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  CalendarDays,
  CreditCard,
  Gift,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  Phone,
  Settings,
  Shield,
  UserRound,
  ClipboardList,
  Clock,
} from "lucide-react";
import { NotificationBell } from "@/components/app/NotificationBell";
import { SessionKeeper } from "@/components/app/SessionKeeper";
import { LogoMark } from "@/components/BrandLockup";
import {
  AccountFooter,
  BrandHeader,
  ICON_CLASS,
  ICON_STROKE,
  useLogout,
} from "@/components/app/shell-parts";
import {
  Sidebar,
  SidebarBody,
  SidebarLink,
} from "@/components/ui/sidebar";
import { planNameOrNull } from "@/lib/plan-names";
import type { ComponentProps } from "react";

/**
 * The Account Center menu, in the order owners use it. Appointments belong to
 * Professional, so Essential accounts never see that entry. Everything else
 * (receptionist rules, alerts, text follow-ups, the website service) is reached
 * from Business settings so the menu stays short.
 */
const NAV_ITEMS = [
  { href: "/app", key: "overview", icon: LayoutDashboard },
  { href: "/app/calls", key: "callActivity", icon: Phone },
  { href: "/app/availability", key: "answeringHours", icon: Clock },
  { href: "/app/leads", key: "customerRequests", icon: ClipboardList },
  {
    href: "/app/bookings",
    key: "appointments",
    icon: CalendarDays,
    professionalOnly: true,
  },
  { href: "/app/conversations", key: "smsActivity", icon: MessageSquare },
  { href: "/app/settings", key: "businessSettings", icon: Settings },
  { href: "/billing", key: "billing", icon: CreditCard },
  { href: "/app/referrals", key: "referrals", icon: Gift },
  { href: "/app/settings/account", key: "accountSettings", icon: UserRound },
  { href: "/app/support", key: "support", icon: HelpCircle },
] as const;

const ALL_HREFS: string[] = NAV_ITEMS.map((item) => item.href);

function itemIsActive(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === "/app";
  const matches = pathname === href || pathname.startsWith(`${href}/`);
  if (!matches) return false;
  return !ALL_HREFS.some(
    (other) =>
      other !== href &&
      other.length > href.length &&
      (pathname === other || pathname.startsWith(`${other}/`)),
  );
}

export function AppShell({
  children,
  orgName,
  plan,
  userName,
  locale,
  accountType,
  isPlatformAdmin,
  organizationId,
  appointmentsEnabled = false,
  accessExpiresAt,
}: {
  children: React.ReactNode;
  orgName: string;
  plan: string;
  userName: string;
  locale: "en" | "fr";
  accountType?: string;
  isPlatformAdmin?: boolean;
  organizationId: string;
  /** True on Professional: the plan that includes appointments and the calendar. */
  appointmentsEnabled?: boolean;
  /** Unix seconds when the access token expires; the keeper renews it before then. */
  accessExpiresAt?: number;
}) {
  const t = useTranslations("app");
  const pathname = usePathname();
  const isDemo = accountType === "demo";
  const planName = planNameOrNull(plan);
  const [open, setOpen] = useState(false);

  // Close the mobile drawer after the route changes.
  const [menuPath, setMenuPath] = useState(pathname);
  if (pathname !== menuPath) {
    setMenuPath(pathname);
    setOpen(false);
  }

  const logout = useLogout(locale);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !("professionalOnly" in item) || appointmentsEnabled,
  );

  return (
    <div className="flex min-h-screen w-full flex-1 flex-col bg-paper font-cabinet md:flex-row">
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody
          className="justify-between gap-8"
          openMenuLabel={t("nav.menu")}
          closeMenuLabel={t("nav.closeMenu")}
          mobileLeading={
            <div className="flex min-w-0 items-center gap-2">
              <LogoMark className="h-8 w-8 rounded-[9px]" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-heading">
                  TradeCatch
                </p>
                <p className="truncate text-xs text-muted">{orgName}</p>
              </div>
            </div>
          }
          mobileTrailing={<NotificationBell organizationId={organizationId} />}
        >
          <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
            <div className="hidden md:block">
              <BrandHeader />
            </div>
            <div className="mt-2 md:hidden">
              <BrandHeader />
            </div>
            <nav aria-label="TradeCatch" className="mt-8 flex flex-col gap-1">
              {isPlatformAdmin ? (
                <SidebarLink
                  link={{
                    label: t("nav.admin"),
                    href: "/admin",
                    icon: (
                      <Shield
                        className={ICON_CLASS}
                        strokeWidth={ICON_STROKE}
                        aria-hidden
                      />
                    ),
                  }}
                  active={pathname.startsWith("/admin")}
                />
              ) : null}
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = itemIsActive(pathname, item.href);
                return (
                  <SidebarLink
                    key={item.href}
                    link={{
                      label: t(`nav.${item.key}`),
                      href: item.href as ComponentProps<typeof Link>["href"],
                      icon: (
                        <Icon
                          className={ICON_CLASS}
                          strokeWidth={ICON_STROKE}
                          aria-hidden
                        />
                      ),
                    }}
                    active={active}
                  />
                );
              })}
            </nav>
          </div>
          <AccountFooter
            userName={userName}
            detail={[planName ? `${orgName} · ${planName}` : orgName, isDemo ? t("demoAccountBadge") : null]
              .filter(Boolean)
              .join(" · ")}
            onLogout={logout.run}
            logoutPending={logout.pending}
            logoutLabel={t("nav.logout")}
            loggingOutLabel={t("nav.loggingOut")}
          />
        </SidebarBody>
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto hidden w-full max-w-[1240px] justify-end px-6 pt-6 md:flex md:px-8">
          <NotificationBell organizationId={organizationId} />
        </div>
        {/* One content width and gutter for every dashboard page: wide screens get a
            readable measure instead of lines that run edge to edge. */}
        <div className="mx-auto w-full min-w-0 max-w-[1240px] flex-1 px-4 py-5 sm:px-6 md:px-8 md:pt-4 md:pb-10">
          <SessionKeeper accessExpiresAt={accessExpiresAt} locale={locale} />
          {children}
        </div>
      </div>
    </div>
  );
}
