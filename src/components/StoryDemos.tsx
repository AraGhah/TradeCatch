import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { CTAButton } from "@/components/CTAButton";
import { Container } from "@/components/Container";
import { SectionHeading } from "@/components/SectionHeading";
import { WatchDemoButton } from "@/components/WatchDemoButton";
import {
  DEFAULT_STORY_ID,
  STORY_COPY_KEY,
  STORY_MEDIA,
  formatRunTime,
} from "@/components/demo-video/stories";
import {
  CallSimulator,
  type CallSimulatorCopy,
} from "@/components/call-demo/CallSimulator";
import type { CallUi } from "@/components/call-demo/copy";
import { callDemoData } from "@/components/call-demo/data";
import { SCENARIO_IDS } from "@/components/call-demo/scenarios";
import { DemoTabs } from "@/components/home/DemoTabs";
import { TradeProvider } from "@/components/home/trade-context";
import {
  MissedCallSimulator,
  type SimulatorCopy,
} from "@/components/home/MissedCallSimulator";
import { launchFlagEnabled, schedulingVerified } from "@/lib/launch-flags";

function PlayGlyph() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-9 w-9 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
    >
      <circle cx="12" cy="12" r="12" fill="#e4762b" />
      <path d="M9.5 7.6v8.8l7.2-4.4z" fill="#0c141e" />
    </svg>
  );
}

/**
 * "See it on the job": the one public demo video (see stories.ts). On a wide
 * screen it is two columns: the pitch (headline, three short benefits, the
 * demo buttons) beside the video card; on a phone they stack. The card is the
 * opener button of the shared WatchDemoButton dialog, which holds the player,
 * its controls and captions. The card keeps its 4:5 picture, and the honesty
 * note (a dramatization with a fictional business) always sits next to it, not
 * only inside the dialog. Server component.
 */
export async function StoryDemos({
  locale,
  id,
  compact = false,
  simulator = false,
}: {
  locale: string;
  id?: string;
  /** Tighter vertical rhythm for the mobile homepage composition. */
  compact?: boolean;
  /**
   * Home page: three tabs. "Simulate a call" opens first (the receptionist
   * handling a call, per trade), then the story video and the text follow-up.
   */
  simulator?: boolean;
}) {
  const t = await getTranslations("demoStories");
  const cta = await getTranslations("cta");
  const lang = locale.startsWith("fr") ? "fr" : "en";
  const key = STORY_COPY_KEY[DEFAULT_STORY_ID];
  const media = STORY_MEDIA[DEFAULT_STORY_ID];
  const title = t(`cards.${key}.title`);
  const benefits = t.raw("benefits") as string[];
  const sim = simulator ? await simulatorCopy(locale) : null;

  const story = (
    <div
      data-reveal
      className="grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)] md:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:gap-[clamp(40px,6vw,88px)]"
    >
      <div className="max-w-[36rem] lg:max-w-none">
        <SectionHeading
          align="left"
          eyebrow={t("eyebrow")}
          title={t("headline")}
          intro={t("intro")}
          className="max-w-none"
        />

        <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
          {benefits.map((benefit) => (
            <li
              key={benefit}
              className="flex items-start gap-3 text-[15.5px] leading-[1.5] text-secondary"
            >
              <span aria-hidden className="mt-0.5 text-muted">
                –
              </span>
              {benefit}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <CTAButton href="/book-audit" variant="ember">
            {cta("bookFreeDemo")}
          </CTAButton>
          <WatchDemoButton
            video={DEFAULT_STORY_ID}
            className="hidden min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] border-[1.5px] border-[rgb(var(--ink-rgb)/0.16)] px-[22px] py-[13px] text-[15px] font-semibold tracking-[-0.01em] text-heading transition-colors hover:border-navy lg:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
          >
            {cta("watchDemo")}
          </WatchDemoButton>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[264px] sm:max-w-[300px] md:mx-0 lg:max-w-[360px]">
        <WatchDemoButton
          video={DEFAULT_STORY_ID}
          className="group tc-card block h-full w-full overflow-hidden text-left transition-[box-shadow] duration-200 hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
        >
          {/* The button is named from its content (WCAG 2.5.3: the name contains the visible text); this cue says what it does. */}
          <span className="sr-only">{t("watchLabel")} </span>
          <span className="relative block aspect-[4/5] overflow-hidden bg-navy">
            <Image
              src={media.poster}
              alt=""
              fill
              unoptimized
              sizes="(min-width: 1024px) 360px, 92vw"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.035]"
            />
            <span
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-navy/75 via-navy/5 to-transparent"
            />
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-2.5 text-white">
              <PlayGlyph />
              <span className="font-mono text-[12.5px] font-semibold">
                {formatRunTime(media.seconds[lang])}
              </span>
            </span>
          </span>
          <span className="block p-4">
            <span className="block font-heading text-[18px] font-bold tracking-[-0.028em] text-heading">
              {title}
            </span>
            <span className="mt-1.5 block text-[14px] leading-[1.5] text-muted">
              {t(`cards.${key}.blurb`)}
            </span>
          </span>
        </WatchDemoButton>
        <p className="mt-3 text-[13px] leading-[1.5] text-muted">{t("note")}</p>
      </div>
    </div>
  );

  return (
    <section
      id={id}
      className={`scroll-mt-24 border-y border-[rgb(var(--ink-rgb)/0.08)] bg-paper ${
        compact ? "py-6 sm:py-8" : ""
      }`}
      style={compact ? undefined : { padding: "var(--section-y) 0" }}
    >
      <Container>
        {sim ? (
          <TradeProvider initial={SCENARIO_IDS[0]}>
            <DemoTabs
              label={sim.call.tabsLabel}
              tabs={[sim.call.tabStory, sim.call.tabCall, sim.call.tabSms]}
              initial={1}
              panels={[
                story,
                <CallSimulator
                  key="call"
                  ui={sim.call.ui}
                  copy={sim.call.copy}
                  trades={sim.call.trades}
                  demos={sim.call.demos}
                />,
                <MissedCallSimulator
                  key="sms"
                  copy={sim.copy}
                  booked={sim.booked}
                />,
              ]}
            />
          </TradeProvider>
        ) : (
          story
        )}
      </Container>
    </section>
  );
}

/** The simulators' strings, resolved here so the client parts need no namespace. */
async function simulatorCopy(locale: string) {
  const t = await getTranslations("demoStories.simulator");
  const p = await getTranslations("productPreview");
  const c = await getTranslations("callDemo");
  const booked = schedulingVerified();
  const flags = { booking: booked, transfer: launchFlagEnabled("callTransfer") };
  const raw = (key: string) => c.raw(key);
  const call = {
    tabsLabel: c("sim.tabsLabel"),
    tabStory: c("sim.tabStory"),
    tabCall: c("sim.tabCall"),
    tabSms: c("sim.tabSms"),
    ui: c.raw("ui") as CallUi,
    copy: {
      badge: c("sim.badge"),
      title: c("sim.title"),
      intro: c("sim.intro"),
      tradeLabel: c("sim.tradeLabel"),
      scenario: c.raw("sim.scenario") as CallSimulatorCopy["scenario"],
      note: c("sim.note"),
      proLink: c("sim.proLink"),
    } satisfies CallSimulatorCopy,
    trades: SCENARIO_IDS.map((id) => ({ id, label: c(`scenarios.${id}.label`) })),
    demos: Object.fromEntries(
      SCENARIO_IDS.map((id) => [id, callDemoData(raw, locale, id, flags)]),
    ) as Record<(typeof SCENARIO_IDS)[number], ReturnType<typeof callDemoData>>,
  };
  const copy: SimulatorCopy = {
    badge: t("badge"),
    title: t("title"),
    intro: t("intro"),
    tradeLabel: t("tradeLabel"),
    trades: t.raw("trades") as SimulatorCopy["trades"],
    start: t("start"),
    again: t("again"),
    skip: t("skip"),
    note: t("note"),
    appTitle: t("appTitle"),
    today: t("today"),
    newToday: t("newToday"),
    empty: t("empty"),
    newCustomer: t("newCustomer"),
    line: p("line"),
    textBack: t("textBack"),
    reply: p("sms4"),
    confirm: booked ? p("sms7Booked") : p("sms7Request"),
    threadLabel: t("threadLabel"),
    fieldService: t("fieldService"),
    fieldName: t("fieldName"),
    fieldAddress: t("fieldAddress"),
    fieldWhen: booked ? t("fieldBooked") : t("fieldRequest"),
    name: t("name"),
    address: t("address"),
    when: booked ? p("slotThu") : t("prefers"),
    weekLabel: t("weekLabel"),
    days: t.raw("days") as string[],
    otherJob: t("otherJob"),
    tentative: t("tentative"),
    notifyTitle: booked ? p("notifyBookedTitle") : p("notifyRequestTitle"),
    resultFrom: p("resultFrom"),
    resultTo: booked ? p("resultBooked") : p("resultRequest"),
    status: {
      ringing: t("status.ringing"),
      missed: t("status.missed"),
      texted: t("status.texted"),
      replied: t("status.replied"),
      captured: t("status.captured"),
      scheduled: booked ? t("status.booked") : t("status.request"),
    },
  };
  return { booked, copy, call };
}
