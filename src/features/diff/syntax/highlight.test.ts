import { describe, expect, it } from "vitest";

import type { FileDiff } from "@/ipc";

import { diffRows } from "../diffRows";
import { highlightRows } from "./highlight";

const DIFF: FileDiff = {
  binary: false,
  truncated: false,
  hunks: [
    {
      header: "@@ -1,2 +1,2 @@",
      lines: [
        { kind: "removed", oldLine: 1, newLine: null, text: "/* old" },
        { kind: "added", oldLine: null, newLine: 1, text: "let x = 1;" },
        { kind: "removed", oldLine: 2, newLine: null, text: "end */" },
        { kind: "context", oldLine: 3, newLine: 2, text: "let y;" },
      ],
    },
  ],
};

describe("highlightRows", () => {
  it("gives nothing for a file of an unknown language", () => {
    expect(highlightRows(diffRows(DIFF), "notes.txt")).toBeUndefined();
  });

  it("keeps the open comment of the old version out of the new lines", () => {
    const syntax = highlightRows(diffRows(DIFF), "a.ts") ?? [];

    expect(syntax[0]).toBeUndefined();
    expect(syntax[2]?.[0]).toEqual({ text: "let", kind: "keyword" });
    expect(syntax[3]).toEqual([{ text: "end */", kind: "comment" }]);
    expect(syntax[4]?.[0]).toEqual({ text: "let", kind: "keyword" });
  });
});
