"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import {
  Activity,
  Building2,
  ChartColumn,
  ClipboardCheck,
  CreditCard,
  FlaskConical,
  Gauge,
  Gift,
  Globe,
  Headphones,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  MonitorCheck,
  PhoneCall,
  Receipt,
  Rocket,
  ScrollText,
  Store,
  Target,
  Wallet,
} from "lucide-react";
import { ICON_CLASS, ICON_STROKE } from "@/components/app/shell-parts";
import { SidebarLink, useSidebar } from "@/components/ui/sidebar";
import { usePathname } from "@/i18n/navigation";

const GROUPS = [
  {
    key: "groupPlatform",
    items: [
      { href: "/admin", key: "navOverview", icon: LayoutDashboard },
      { href: "/admin/analytics", key: "navAnalytics", icon: ChartColumn },
      { href: "/admin/audit-logs", key: "navAuditLogs", icon: ScrollText },
    ],
  },
  {
    key: "groupCustomers",
    items: [
      { href: "/admin/businesses", key: "navBusinesses", icon: Building2 },
      { href: "/admin/subscriptions", key: "navSubscriptions", icon: CreditCard },
      { href: "/admin/payments", key: "navPayments", icon: Receipt },
      { href: "/admin/website-requests", key: "navWebsiteRequests", icon: Globe },
    ],
  },
  {
    key: "groupGrowth",
    items: [
      { href: "/admin/sales", key: "navSales", icon: Target },
      { href: "/admin/referrals", key: "navReferrals", icon: Gift },
      { href: "/admin/pilots", key: "navPilots", icon: ClipboardCheck },
    ],
  },
  {
    key: "groupReliability",
    items: [
      { href: "/admin/system-health", key: "navHealth", icon: Activity },
      { href: "/admin/monitoring", key: "navReliability", icon: Gauge },
      { href: "/admin/monitoring/receptionist", key: "navReceptionist", icon: PhoneCall },
      { href: "/admin/monitoring/jobs", key: "navJobs", icon: ListChecks },
      { href: "/admin/monitoring/costs", key: "navCosts", icon: Wallet },
    ],
  },
  {
    key: "groupOperations",
    items: [
      { href: "/admin/support", key: "navSupport", icon: Headphones },
      { href: "/admin/account-recovery", key: "navAccountRecovery", icon: KeyRound },
      { href: "/admin/installations", key: "navInstallations", icon: MonitorCheck },
      { href: "/admin/qa", key: "navQa", icon: FlaskConical },
      { href: "/admin/launch", key: "navLaunch", icon: Rocket },
      { href: "/app", key: "navApp", icon: Store },
    ],
  },
] as const;

const ALL: string[] = GROUPS.flatMap((group) => group.items.map((item) => item.href));

/** The most specific entry wins: /admin/monitoring/jobs lights "Jobs", not the desk above it. */
function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  const matches = pathname === href || pathname.startsWith(`${href}/`);
  if (!matches) return false;
  return !ALL.some(
    (other) =>
      other !== href &&
      other.length > href.length &&
      (pathname === other || pathname.startsWith(`${other}/`)),
  );
}

/** The console's menu. Lives inside a `Sidebar`, which decides whether labels show. */
export function AdminNav() {
  const t = useTranslations("admin.platform");
  const pathname = usePathname();
  const { open, animate } = useSidebar();
  const showLabels = open || !animate;
  const nav = useRef<HTMLElement>(null);

  // The menu is taller than a small screen: keep the current page's entry in view.
  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <nav ref={nav} aria-label="TradeCatch Admin" className="mt-6 flex flex-col gap-5">
      {GROUPS.map((group) => (
        <div key={group.key}>
          {showLabels ? (
            <p className="whitespace-pre px-2 pb-1 text-xs font-semibold text-muted">
              {t(group.key)}
            </p>
          ) : (
            <hr className="mx-2 mb-2 border-[rgb(var(--ink-rgb)/0.12)]" />
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <SidebarLink
                    link={{
                      label: t(item.key),
                      href: item.href,
                      icon: <Icon className={ICON_CLASS} strokeWidth={ICON_STROKE} aria-hidden />,
                    }}
                    active={isActive(pathname, item.href)}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
