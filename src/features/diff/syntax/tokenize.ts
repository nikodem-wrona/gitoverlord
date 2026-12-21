import type { Language } from "./languages";

/** The kind of a piece of code. Each kind has a color token. */
export type SyntaxKind =
  "keyword" | "string" | "number" | "comment" | "type" | "function" | "tag";

/** A piece of one line. A token without `kind` is plain text. */
export interface SyntaxToken {
  text: string;
  kind?: SyntaxKind;
}

/** A comment or a string that is still open at the end of a line. */
export type LineState = { kind: "comment" | "string"; close: string } | null;

const WORD = /[#@]?[A-Za-z_$][\w$]*/y;
const NUMBER = /(?:0[xob][\da-f_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:e[+-]?\d+)?)\w*/iy;
const CHAR = /'(?:\\.[^']*|[^\\'])'/y;
const LIFETIME = /'\w+/y;
const TAG_BEFORE = /[\s(={>,:?&|]/;
/** The text after the name of a call, with type arguments such as `<T>`. */
const CALL_AFTER = /^(?:::)?(?:<[\w\s,:'&<>[\]]*>)?\s*\(/;

/** Finds where `close` ends a string or a comment, after `from`. Skips escaped characters. */
function findClose(
  text: string,
  from: number,
  close: string,
  escapes: boolean,
) {
  for (let i = from; i < text.length; i += 1) {
    if (escapes && text[i] === "\\") i += 1;
    else if (text.startsWith(close, i)) return i;
  }
  return -1;
}

function match(pattern: RegExp, text: string, at: number): string | undefined {
  pattern.lastIndex = at;
  return pattern.exec(text)?.[0];
}

class LineTokens {
  readonly tokens: SyntaxToken[] = [];
  state: LineState = null;

  push(text: string, kind?: SyntaxKind) {
    const last = this.tokens.at(-1);
    if (last && last.kind === kind) last.text += text;
    else this.tokens.push(kind ? { text, kind } : { text });
  }
}

/**
 * Reads the end of a comment or a string that starts at `at`. With no end on
 * the line, the line state keeps it open.
 */
function closed(
  out: LineTokens,
  text: string,
  at: number,
  open: { kind: "comment" | "string"; close: string; skip: number },
): number {
  const escapes = open.kind === "string";
  const end = findClose(text, at + open.skip, open.close, escapes);
  if (end < 0) {
    out.push(text.slice(at), open.kind);
    out.state = { kind: open.kind, close: open.close };
    return text.length;
  }
  const stop = end + open.close.length;
  out.push(text.slice(at, stop), open.kind);
  return stop;
}

function isTag(text: string, at: number): boolean {
  const lt = text[at - 1] === "/" ? at - 2 : at - 1;
  if (text[lt] !== "<") return false;
  return lt === 0 || TAG_BEFORE.test(text[lt - 1] ?? "");
}

function wordKind(
  word: string,
  text: string,
  end: number,
  language: Language,
): SyntaxKind | undefined {
  if (language.keywords.has(word)) return "keyword";
  if (language.constants.has(word)) return "number";
  if (language.tags && isTag(text, end - word.length)) return "tag";
  if (CALL_AFTER.test(text.slice(end, end + 80))) return "function";
  if (/^[A-Z][A-Z\d_]+$/.test(word)) return "number";
  if (/^[A-Z]/.test(word)) return "type";
  return undefined;
}

/** Reads one token at `at` that is not a comment. Returns where the next token starts. */
function readToken(out: LineTokens, text: string, at: number, lang: Language) {
  const long = lang.longQuotes.find((quote) => text.startsWith(quote, at));
  if (long !== undefined) {
    return closed(out, text, at, {
      kind: "string",
      close: long,
      skip: long.length,
    });
  }
  if (lang.lifetimes && text[at] === "'") {
    const literal = match(CHAR, text, at) ?? match(LIFETIME, text, at) ?? "'";
    out.push(literal, literal.endsWith("'") ? "string" : "type");
    return at + literal.length;
  }
  const quote = lang.quotes.find((q) => text[at] === q);
  if (quote !== undefined) {
    const end = findClose(text, at + 1, quote, true);
    const stop = end < 0 ? text.length : end + 1;
    out.push(text.slice(at, stop), "string");
    return stop;
  }
  const number = /\d/.test(text[at] ?? "")
    ? match(NUMBER, text, at)
    : undefined;
  if (number !== undefined) {
    out.push(number, "number");
    return at + number.length;
  }
  const word = match(WORD, text, at);
  if (word !== undefined) {
    out.push(word, wordKind(word, text, at + word.length, lang));
    return at + word.length;
  }
  out.push(text[at] ?? "");
  return at + 1;
}

/**
 * Splits one line of code into tokens. `state` is the state at the end of
 * the line before, so a comment or a string can go on over more lines.
 */
export function tokenizeLine(
  text: string,
  language: Language,
  state: LineState,
): { tokens: SyntaxToken[]; state: LineState } {
  const out = new LineTokens();
  let at = state ? closed(out, text, 0, { ...state, skip: 0 }) : 0;
  while (at < text.length) {
    if (language.lineComments.some((open) => text.startsWith(open, at))) {
      out.push(text.slice(at), "comment");
      break;
    }
    const block = language.blockComment;
    if (block && text.startsWith(block[0], at)) {
      const open = { kind: "comment" as const, close: block[1] };
      at = closed(out, text, at, { ...open, skip: block[0].length });
    } else {
      at = readToken(out, text, at, language);
    }
  }
  return { tokens: out.tokens, state: out.state };
}
