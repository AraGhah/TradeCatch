import { OutcomeBadge } from "@/components/industries/OutcomeBadge";
import type { OutcomeKind } from "@/content/industries/types";
import styles from "./industries.module.css";

/**
 * The hero's small story, laid over the drawings: the phone rings, TradeCatch
 * picks up, the result arrives. Three faces in one grid cell, played once with
 * CSS alone; the last face is the resting state, and the only one shown with
 * reduced motion. Decorative: the same facts are in the page text below.
 */
export function HeroCall({
  incoming,
  inbound,
  answered,
  outcome,
}: {
  incoming: string;
  inbound: string;
  answered: string;
  outcome: { kind: OutcomeKind; kindLabel: string; title: string };
}) {
  return (
    <div aria-hidden="true" className={styles.heroCall}>
      <div className={styles.heroFace}>
        <span className={styles.heroHandset}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
            <path d="M21 16.4v2.7a1.9 1.9 0 0 1-2 1.9A17.6 17.6 0 0 1 3 5a1.9 1.9 0 0 1 1.9-2h2.7c.9 0 1.7.7 1.8 1.6l.5 2.4c.1.6-.1 1.2-.6 1.6L8 9.900a14 14 0 0 0 6.100 6.100l1.300-1.300c.4-.5 1-.7 1.600-.6l2.400.5c.9.100 1.600.9 1.600 1.800z" />
          </svg>
        </span>
        <span>
          <span className={styles.heroKicker}>{incoming}</span>
          <span className={styles.heroTitle}>{inbound}</span>
        </span>
      </div>
      <div className={styles.heroFace}>
        <span className={styles.heroWave}>
          {[0.5, 0.9, 0.6, 1, 0.45, 0.8, 0.55].map((height, i) => (
            <span key={i} style={{ height: `${height * 100}%`, animationDelay: `${-i * 130}ms` }} />
          ))}
        </span>
        <span className={styles.heroTitle}>{answered}</span>
      </div>
      <div className={styles.heroFace}>
        <span>
          <OutcomeBadge kind={outcome.kind} label={outcome.kindLabel} />
          <span className={styles.heroTitle}>{outcome.title}</span>
        </span>
      </div>
    </div>
  );
}
