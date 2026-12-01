/**
 * Keep only the creator's new words. Mail clients quote the previous message below the reply
 * ("On <date>, <name> <email> wrote:" often wrapped over 2-3 lines, "> quoted" lines, Outlook
 * "From: / Sent:" headers). Reading the quoted invitation would pick up OUR fee as the creator's.
 */
export function stripQuoted(text: string): string {
  const t = text.replace(/\r/g, "");
  const cuts: number[] = [];
  const add = (re: RegExp) => {
    const m = re.exec(t);
    if (m) cuts.push(m.index);
  };
  add(/^[ \t]*On\b[^]{0,300}?\bwrote:[ \t]*$/m); // Gmail/Apple, even when wrapped over lines
  add(/^[ \t]*>/m); // quoted lines
  add(/^[ \t]*-{2,}\s*(Original Message|Forwarded message)\s*-{2,}/im);
  add(/^[ \t]*From:[^\n]+\n[ \t]*(Sent|Date):/im); // Outlook
  add(/^[ \t]*_{5,}\s*$/m);
  const cut = cuts.length ? Math.min(...cuts) : t.length;
  return t.slice(0, cut).trim();
}
