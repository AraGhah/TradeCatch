/**
 * Clean-up of a speech-to-text transcript before details are read from it.
 *
 * Ported to TypeScript from Handy (https://github.com/cjpais/Handy),
 * src-tauri/src/audio_toolkit/text.rs: `remove_filler_words`,
 * `collapse_stutters` and the sentence-capital hand-over. Copyright (c) 2025
 * CJ Pais, MIT License (full notice in THIRD-PARTY-LICENSES.md).
 *
 * Changes from Handy: only English and French are handled (the receptionist's
 * two languages); "heu" is added to the French list (a common transcription
 * of "euh"); word boundaries are Unicode-aware for French letters; custom
 * filler lists and the master toggle are not ported.
 *
 * Why: the extractor took the first words after "my name is" / "je m'appelle"
 * as the name, so "My name is um John Smith" saved "Um John Smith", "uh uh
 * John Smith" saved "Uh Uh John", and "45 rue rue rue Saint-Denis" found no
 * address at all (2026-12-01).
 */

import type { ReceptionistLanguage } from "./types";

/**
 * Not a word in English or French, so removing them cannot change meaning
 * whatever the call's language. Anything that is a real word somewhere
 * ("um" in Portuguese and German, "ah", "eh", "mm" for millimetres) is in the
 * language lists instead.
 */
const UNIVERSAL_FILLERS = ["uh", "uhm", "umm", "uhh", "uhhh", "ehh", "ehm", "ahm", "hmm", "hm", "mmm"];

/** Removed only when the call's language is known to be this one. */
const LANGUAGE_FILLERS: Record<ReceptionistLanguage, readonly string[]> = {
  en: ["um", "ah", "eh"],
  fr: ["euh", "heu"],
};

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A filler as a whole word (not inside another word), with the comma or period
 * after it. Not next to @ . _ - or an apostrophe either, so an email such as
 * "um@site.ca" or a domain such as "hm.ca" is never cut.
 */
function fillerPattern(words: readonly string[]): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}@._'\\u2019-])(?:${words.map(escape).join("|")})(?![\\p{L}\\p{N}@_'\\u2019-]|\\.[\\p{L}\\p{N}])[,.]?`,
    "giu",
  );
}

const PATTERNS: Record<ReceptionistLanguage | "unknown", RegExp> = {
  en: fillerPattern([...UNIVERSAL_FILLERS, ...LANGUAGE_FILLERS.en]),
  fr: fillerPattern([...UNIVERSAL_FILLERS, ...LANGUAGE_FILLERS.fr]),
  unknown: fillerPattern(UNIVERSAL_FILLERS),
};

/** ". ! ?" and the ellipsis (written as a code so the Worker bundle stays Latin-1). */
const SENTENCE_END = ".!?" + String.fromCharCode(0x2026);

/** Nothing kept yet, or the last visible character ends a sentence. */
function opensSentence(kept: string): boolean {
  const last = kept.trimEnd().at(-1);
  return last === undefined || SENTENCE_END.includes(last);
}

/**
 * Deletes every filler. One that opened a sentence with a capital hands it on,
 * so "Euh, je m'appelle Jean" becomes "Je m'appelle Jean", not "je m'appelle".
 */
function removeFillers(text: string, pattern: RegExp): string {
  let kept = "";
  let resume = 0;
  let capitalOwed = false;
  const push = (segment: string) => {
    if (capitalOwed) {
      const index = segment.search(/[\p{L}\p{N}]/u);
      if (index >= 0) {
        capitalOwed = false;
        kept += segment.slice(0, index) + segment.charAt(index).toUpperCase() + segment.slice(index + 1);
        return;
      }
    }
    kept += segment;
  };
  pattern.lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    push(text.slice(resume, match.index));
    const capitalized = /^\p{Lu}/u.test(match[0]);
    capitalOwed ||= capitalized && opensSentence(kept);
    resume = match.index + match[0].length;
  }
  push(text.slice(resume));
  return kept;
}

/** Three or more of the same word in a row ("rue rue rue") become one; two are kept ("très très"). */
function collapseStutters(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    const word = words[i]!;
    const lower = word.toLowerCase();
    let count = 1;
    if (/^\p{L}+$/u.test(word)) {
      while (i + count < words.length && words[i + count]!.toLowerCase() === lower) count += 1;
    }
    out.push(word);
    i += count >= 3 ? count : 1;
  }
  return out.join(" ");
}

/**
 * The transcript with fillers and stutters removed and spaces tidied. With no
 * known language only the universal fillers go: "um" is not removed from text
 * that might be another language.
 */
export function cleanTranscript(text: string, language?: ReceptionistLanguage): string {
  const pattern = PATTERNS[language ?? "unknown"];
  return collapseStutters(removeFillers(text, pattern))
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/^[,.\s]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
