/**
 * Words in any language, for both search indexes.
 *
 * They used to know a-z only: a note in Hindi or Japanese couldn't be found
 * at all, and "café" was indexed as "caf".
 */

/** Written without spaces between words, so a pair of characters stands in for a word. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const UNSPACED_RUNS = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\u30fc\u3005]+)/u;

const HAN = /\p{Script=Han}/u;

/** One spelling per word: width and composition made equal, and Latin accents dropped, so "cafe" finds "café". Marks other scripts need stay; joiners that only change how a word is drawn go. */
export function fold(text: string): string {
  // Nothing to do for plain English, which is most text.
  if (/^[\x00-\x7f]*$/.test(text)) return text;
  return text.replace(/[\u200c\u200d]/g, "").normalize("NFKD").replace(/(\p{Script=Latin})[\u0300-\u036f]+/gu, "$1").normalize("NFKC");
}

/** Index terms for one run of letters outside a-z: the word itself, or its character pairs where words aren't spaced. */
export function termsOfRun(run: string): string[] {
  if (!UNSPACED.test(run)) return [run];
  return run.split(UNSPACED_RUNS).filter(Boolean).flatMap((part) => {
    const chars = [...part];
    if (!UNSPACED.test(part) || chars.length < 3) return [part];
    // A Han character on its own between kana is a word by itself: 猫 in 猫が好き.
    const alone = chars.filter((c, i) => HAN.test(c) && !HAN.test(chars[i - 1] ?? "") && !HAN.test(chars[i + 1] ?? ""));
    return [...chars.slice(1).map((c, i) => chars[i]! + c), ...alone];
  });
}
