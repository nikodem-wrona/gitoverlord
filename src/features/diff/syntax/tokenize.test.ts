import { describe, expect, it } from "vitest";

import { type Language, languageOf } from "./languages";
import { type LineState, type SyntaxToken, tokenizeLine } from "./tokenize";

function language(path: string): Language {
  const found = languageOf(path);
  if (!found) throw new Error(`No language for ${path}.`);
  return found;
}

/** The tokens that have a kind, as `kind:text`. */
function kinds(text: string, path: string, state: LineState = null) {
  return tokenizeLine(text, language(path), state)
    .tokens.filter((token: SyntaxToken) => token.kind)
    .map((token) => `${token.kind}:${token.text}`);
}

describe("languageOf", () => {
  it("finds the language from the extension or the name", () => {
    expect(languageOf("src/app.TSX")).toBeDefined();
    expect(languageOf("crates/core/lib.rs")).toBeDefined();
    expect(languageOf("docker/Dockerfile")).toBeDefined();
  });

  it("gives nothing for an unknown file", () => {
    expect(languageOf("notes.txt")).toBeUndefined();
    expect(languageOf("README")).toBeUndefined();
    expect(languageOf(".gitignore")).toBeUndefined();
  });
});

describe("tokenizeLine", () => {
  it("keeps the whole text of the line", () => {
    const text = '  const x = call("a", 42); // note';
    const { tokens } = tokenizeLine(text, language("a.ts"), null);

    expect(tokens.map((token) => token.text).join("")).toBe(text);
  });

  it("finds keywords, strings, numbers, calls, types, and comments", () => {
    expect(kinds('const item: Item = make("a", 4.5); // done', "a.ts")).toEqual(
      [
        "keyword:const",
        "type:Item",
        "function:make",
        'string:"a"',
        "number:4.5",
        "comment:// done",
      ],
    );
  });

  it("colors constants such as true, null, and ALL_CAPS names", () => {
    expect(kinds("x = null || MAX_SIZE || true", "a.js")).toEqual([
      "number:null",
      "number:MAX_SIZE",
      "number:true",
    ]);
  });

  it("skips an escaped quote in a string", () => {
    expect(kinds(String.raw`"a \" b" + c`, "a.ts")).toEqual([
      String.raw`string:"a \" b"`,
    ]);
  });

  it("carries an open block comment to the next line", () => {
    const first = tokenizeLine("x /* start", language("a.c"), null);

    expect(first.state).toEqual({ kind: "comment", close: "*/" });
    expect(kinds("still */ int y", "a.c", first.state)).toEqual([
      "comment:still */",
      "keyword:int",
    ]);
  });

  it("carries an open long string to the next line", () => {
    const first = tokenizeLine('doc = """Start', language("a.py"), null);

    expect(first.state).toEqual({ kind: "string", close: '"""' });
    expect(kinds('end""" # done', "a.py", first.state)).toEqual([
      'string:end"""',
      "comment:# done",
    ]);
  });

  it("tells a Rust lifetime from a character", () => {
    expect(kinds("fn f<'a>(c: char) { 'x' }", "a.rs")).toEqual([
      "keyword:fn",
      "function:f",
      "type:'a",
      "string:'x'",
    ]);
  });

  it("colors the tags of JSX but not a type argument", () => {
    expect(kinds("return <Panel open />;", "a.tsx")).toEqual([
      "keyword:return",
      "tag:Panel",
    ]);
    expect(kinds("let x: Array<string>", "a.tsx")).toEqual([
      "keyword:let",
      "type:Array",
    ]);
  });
});
