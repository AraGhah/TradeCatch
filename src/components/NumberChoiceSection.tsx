import { Check, PhoneForwarded, Smartphone } from "lucide-react";

export type NumberChoiceCopy = {
  title: string;
  intro: string;
  options: { title: string; body: string; badge: string; benefits: string[] }[];
  note: string;
};

const ICONS = [Smartphone, PhoneForwarded];

/** The two ways to connect a phone, given equal weight: both are in every plan. */
export function NumberChoiceSection({ copy }: { copy: NumberChoiceCopy }) {
  return (
    <section id="phone-setup" aria-labelledby="phone-setup-title" className="scroll-mt-28">
      <h2
        id="phone-setup-title"
        className="m-0 font-heading text-[clamp(26px,3vw,38px)] leading-[1.06] font-extrabold tracking-[-0.038em] text-heading"
      >
        {copy.title}
      </h2>
      <p className="mt-4 max-w-[46em] text-[16px] leading-[1.6] text-secondary">{copy.intro}</p>
      <ul className="m-0 mt-7 grid list-none items-stretch gap-4 p-0 md:grid-cols-2 lg:gap-5">
        {copy.options.map((option, index) => {
          const Icon = ICONS[index] ?? Smartphone;
          return (
            <li key={option.title} className="tc-card flex h-full flex-col p-5 sm:p-7">
              <Icon aria-hidden className="h-8 w-8 text-ember-text" strokeWidth={1.7} />
              <h3 className="mt-4 mb-0 font-heading text-[20px] leading-[1.2] font-bold tracking-[-0.02em] text-heading">
                {option.title}
              </h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-secondary">{option.body}</p>
              <ul className="m-0 mt-4 mb-5 flex list-none flex-col gap-2 p-0">
                {option.benefits.map((benefit) => (
                  <li
                    key={benefit}
                    className="flex items-start gap-2.5 text-[15px] leading-[1.45] text-secondary"
                  >
                    <Check
                      aria-hidden
                      className="mt-[3px] h-4 w-4 shrink-0 text-signal-text"
                      strokeWidth={2.5}
                    />
                    {benefit}
                  </li>
                ))}
              </ul>
              <p className="mt-auto mb-0 border-t border-[rgb(var(--ink-rgb)/0.1)] pt-4 text-[14px] font-semibold text-heading">
                {option.badge}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 mb-0 text-[14px] leading-[1.5] text-muted">{copy.note}</p>
    </section>
  );
}
