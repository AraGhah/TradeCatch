/** "+15145550142" → "514 555-0142" for reading; the stored value stays E.164. */
export function prettyPhone(e164: string | null | undefined): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164 ?? "");
  return m ? `${m[1]} ${m[2]}-${m[3]}` : (e164 ?? "");
}
