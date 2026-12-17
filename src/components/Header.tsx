"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/Container";
import { CTAButton } from "@/components/CTAButton";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { MobileNav } from "@/components/MobileNav";
import { BrandLockup } from "@/components/BrandLockup";
import { EmailContactLink } from "@/components/EmailContactLink";
import { AccountLink } from "@/components/AccountLink";
import { SolutionsMenu, type SolutionsNav } from "@/components/SolutionsMenu";
import { useAccountNav } from "@/components/useAccountNav";
import { LinkPendingHint } from "@/components/ui/LinkPendingHint";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/60";

/** The header's compact take on the shared ink button: flat, 38px, one line. */
const DEMO_BUTTON =
  "!h-[38px] !min-h-[38px] whitespace-nowrap !rounded-[var(--radius-sm)] !py-0 !leading-none !shadow-none !duration-[240ms] ease-(--ease-out) hover:!translate-y-0";

/**
 * One item of the desktop nav. Cabinet Grotesk has no 600: a hairline stroke in
 * the text colour adds a little weight to 500 without the jump to bold.
 */
const NAV_LINK =
  "group relative flex items-center whitespace-nowrap px-3.5 text-[15px] font-medium min-[1280px]:[&:lang(en)]:px-[18px] [-webkit-text-stroke:0.2px_currentColor] transition-colors duration-200 min-[1080px]:max-[1279px]:px-2 min-[1080px]:max-[1279px]:[&:lang(en)]:px-3 min-[1080px]:max-[1279px]:text-[14.5px] focus-visible:outline-2 focus-visible:-outline-offset-[14px] focus-visible:outline-orange";

function Arrow() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="-mr-0.5 shrink-0"
    >
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

// Header = the pages that sell. About, FAQ, Help and Receptionist live in the
// footer so no page is linked from both places on desktop. Mobile drawer is a
// shorter conversion path (demo / pricing / FAQ), ending in the account entry
// (login or dashboard), which is not a fixed link: see useAccountNav.
type DesktopNavHref =
  | "/services"
  | "/how-it-works"
  | "/pricing"
  | "/referral";

type MobileNavHref = "/how-it-works" | "/receptionist" | "/pricing" | "/faq";

export function Header({ solutions }: { solutions: SolutionsNav }) {
  const t = useTranslations("nav");
  const cta = useTranslations("cta");
  const site = useTranslations("site");
  const pathname = usePathname();
  const account = useAccountNav();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 10);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const links: { href: DesktopNavHref; label: string }[] = [
    { href: "/services", label: t("services") },
    { href: "/how-it-works", label: t("howItWorks") },
    { href: "/pricing", label: t("pricing") },
    { href: "/referral", label: t("referral") },
  ];

  const mobileLinks: { href: MobileNavHref; label: string }[] = [
    { href: "/how-it-works", label: t("howItWorks") },
    { href: "/receptionist", label: t("demo") },
    { href: "/pricing", label: t("pricing") },
    { href: "/faq", label: t("faq") },
  ];

  return (
    <header
      className={`sticky top-0 z-[60] border-b backdrop-blur-[16px] backdrop-saturate-150 transition-[background-color,border-color] duration-300 ${
        scrolled
          ? "border-[rgb(var(--ink-rgb)/0.1)] bg-[rgb(var(--paper-rgb)/0.9)]"
          : "border-[rgb(var(--ink-rgb)/0.06)] bg-[rgb(var(--paper-rgb)/0.78)]"
      }`}
    >
      <Container className="flex h-(--header-h) items-center">
        {/* Three sections: brand, links, utilities. The spare width is split
            evenly on both sides of the links. */}
        <div className="flex h-full w-full items-center justify-between">
          <Link
            href="/"
            className={`flex h-10 shrink-0 items-center rounded-[var(--radius-sm)] font-heading ${FOCUS_RING}`}
          >
            <BrandLockup />
          </Link>

          {/* The padding is the smallest gap allowed beside either neighbour. */}
          <nav className="hidden h-full items-stretch px-4 min-[1080px]:flex min-[1080px]:max-[1279px]:px-2">
            <SolutionsMenu nav={solutions} linkClassName={NAV_LINK} />
            {links.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`${NAV_LINK} ${
                    active ? "text-heading" : "text-text hover:text-heading"
                  }`}
                >
                  <span className="relative">
                    {link.label}
                    {/* Just under the words and exactly as wide. Ink hints on
                        hover; ember marks the current page. */}
                    <span
                      aria-hidden="true"
                      data-nav-underline
                      className={`absolute inset-x-0 -bottom-[7px] h-0.5 origin-left rounded-full transition-[scale,background-color] duration-300 ease-(--ease-out) ${
                        active
                          ? "scale-x-100 bg-orange"
                          : "scale-x-0 bg-[rgb(var(--ink-rgb)/0.28)] group-hover:scale-x-100"
                      }`}
                    />
                  </span>
                  <LinkPendingHint className="!absolute right-0 !ml-0" />
                </Link>
              );
            })}
          </nav>

          {/* One cluster at every width, so there is exactly one account link:
              before the demo button on desktop and on phones alike. The small
              demo button stays on ONE line by giving way: below 385px it leaves
              the bar (the menu still has the full-width one), and a signed-in
              visitor's longer account label takes its place below 480px. */}
          <div className="flex items-center gap-1 pl-3 min-[1080px]:pl-0 max-[430px]:gap-0.5 max-[430px]:pl-1">
            <div className="hidden items-center gap-0.5 min-[1080px]:flex">
              <span
                aria-hidden="true"
                data-nav-separator
                className="mr-2 h-5 w-px bg-[rgb(var(--ink-rgb)/0.14)] min-[1280px]:mr-3"
              />
              <EmailContactLink
                email={site("email")}
                label={t("emailUs")}
                className={`tc-nav-quiet group flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-secondary transition-colors duration-200 hover:bg-[rgb(var(--ink-rgb)/0.05)] hover:text-heading ${FOCUS_RING}`}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                  className="transition-[translate] duration-200 ease-(--ease-out) group-hover:-translate-y-px"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3.5 7 8.5 6 8.5-6" />
                </svg>
              </EmailContactLink>
              <LocaleSwitcher />
            </div>

            <AccountLink account={account} />

            <CTAButton
              href="/book-audit"
              variant="ink"
              size="sm"
              className={`${DEMO_BUTTON} ml-2 !hidden !gap-2.5 !pl-[18px] !pr-4 !text-[14px] min-[1080px]:!inline-flex`}
            >
              <span className="min-[1280px]:hidden">{t("demoCompact")}</span>
              <span className="hidden min-[1280px]:inline">
                {cta("bookFreeDemo")}
              </span>
              <Arrow />
            </CTAButton>

            <CTAButton
              href="/book-audit"
              variant="ink"
              size="sm"
              className={`${DEMO_BUTTON} ml-1 min-w-[80px] !gap-1.5 !px-3.5 !text-[13.5px] max-[430px]:!px-2.5 max-[430px]:!text-[12.5px] max-[385px]:!hidden min-[1080px]:!hidden ${
                account.state === "signed_in" ? "max-[480px]:!hidden" : ""
              }`}
            >
              <span>{cta("bookAuditShort")}</span>
              <span className="contents max-[430px]:hidden">
                <Arrow />
              </span>
            </CTAButton>

            <div className="ml-1 max-[430px]:ml-0.5 min-[1080px]:hidden">
              <MobileNav
                links={mobileLinks}
                solutions={solutions}
                account={account}
                ctaLabel={cta("bookFreeDemo")}
                email={site("email")}
                emailLabel={t("emailUs")}
              />
            </div>
          </div>
        </div>
      </Container>
    </header>
  );
}
