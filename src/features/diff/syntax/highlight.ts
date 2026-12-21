import type { DiffRow } from "../diffRows";
import { languageOf } from "./languages";
import { type LineState, type SyntaxToken, tokenizeLine } from "./tokenize";

/**
 * Splits the code of each line row into tokens, in the order of `rows`.
 *
 * The old and the new version each keep their own state, so a comment that a
 * removed line opens does not color the added lines. Each hunk starts with no
 * open comment or string. Gives `undefined` for a file of an unknown language.
 */
export function highlightRows(
  rows: readonly DiffRow[],
  path: string,
): (SyntaxToken[] | undefined)[] | undefined {
  const language = languageOf(path);
  if (!language) return undefined;
  let before: LineState = null;
  let after: LineState = null;
  return rows.map((row) => {
    if (row.type !== "line") {
      before = null;
      after = null;
      return undefined;
    }
    const { kind, text } = row.line;
    const start = kind === "removed" ? before : after;
    const { tokens, state } = tokenizeLine(text, language, start);
    if (kind !== "added") before = state;
    if (kind !== "removed") after = state;
    return tokens;
  });
}
