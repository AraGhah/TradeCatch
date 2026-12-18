"use client";

import { useTranslations } from "next-intl";
import { formatCallDuration } from "@/product/receptionist/call-format";

/** One line the receptionist rang for the caller (see TransferAttempt in types.ts). */
export type TransferAttemptRow = {
  targetName?: string;
  status?: string;
  failure?: string;
  mechanism?: string;
  answerConfirmed?: boolean;
  connectSeconds?: number;
  talkSeconds?: number;
};

const KNOWN_RESULTS = [
  "no_answer",
  "busy",
  "declined",
  "voicemail",
  "hung_up",
  "no_confirmation",
  "invalid_number",
  "caller_left",
] as const;

/** What happened to each transfer attempt on a call, in the owner's words. */
export function TransferAttemptList({ attempts }: { attempts: TransferAttemptRow[] }) {
  const t = useTranslations("app.receptionist.history");
  if (attempts.length === 0) return null;

  function result(a: TransferAttemptRow): string {
    if (a.status === "completed")
      // A cold transfer cannot tell a person from a voicemail greeting.
      return t(a.answerConfirmed ? "transferResult.accepted" : "transferResult.connected");
    const reason = a.failure === "timeout" ? "no_answer" : (a.failure ?? a.status);
    const known = KNOWN_RESULTS.find((k) => k === reason);
    return t(`transferResult.${known ?? "failed"}`);
  }

  function name(a: TransferAttemptRow): string {
    // The voice agent names its built-in lines in English; departments keep their name.
    const backup = /^Backup line(?: (\d))?$/.exec(a.targetName ?? "");
    if (backup) return t("transferLine.backup", { n: Number(backup[1] ?? 1) });
    if (a.targetName === "General line") return t("transferLine.general");
    if (a.targetName === "Emergency") return t("transferLine.emergency");
    return a.targetName || t("transferLine.other");
  }

  return (
    <div>
      <p className="m-0 font-semibold">{t("transfers")}</p>
      <ol className="m-0 mt-1 list-decimal space-y-1 pl-5">
        {attempts.map((a, i) => {
          const rang = formatCallDuration(a.connectSeconds);
          const talked = formatCallDuration(a.talkSeconds);
          return (
            <li key={i}>
              {[
                `${name(a)}: ${result(a)}`,
                rang ? t("transferWait", { time: rang }) : "",
                talked ? t("transferTalk", { time: talked }) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
