import { describe, expect, it, vi } from "vitest";

import type { CommitMessage, MockCommandHandlers } from "@/ipc";
import { mockRepository } from "@/test/mockRepository";

import { writeCommitAction, writePullAction } from "./codexActions";

const EMPTY: CommitMessage = { summary: "", description: "" };

describe("Codex actions", () => {
  it("asks before it replaces a typed text", () => {
    const onWritten = vi.fn<(message: CommitMessage) => void>();
    const typed = { summary: "My text", description: "" };

    const empty = writeCommitAction("/r", "plan", 1, {
      current: EMPTY,
      onWritten,
    });
    const filled = writeCommitAction("/r", "plan", 1, {
      current: typed,
      onWritten,
    });

    expect(empty.confirm).toBeUndefined();
    expect(filled.confirm?.confirm).toBe("Replace");
  });

  it("puts the typed text back with Undo", async () => {
    mockRepository();
    const onWritten = vi.fn<(message: CommitMessage) => void>();
    const typed = { summary: "My text", description: "Mine." };
    const action = writeCommitAction("/r", "plan", 1, {
      current: typed,
      onWritten,
    });

    const outcome = await action.run("");
    await (outcome ? outcome.undo?.() : undefined);

    expect(onWritten).toHaveBeenCalledTimes(2);
    expect(onWritten).toHaveBeenLastCalledWith(typed);
  });

  it("stops the run of Codex with Cancel", async () => {
    let fail: (error: unknown) => void = () => {};
    const codexCancel = vi.fn<MockCommandHandlers["codexCancel"]>(() =>
      fail({ kind: "service", message: "Codex stopped." }),
    );
    const codexCommitMessage = vi.fn<MockCommandHandlers["codexCommitMessage"]>(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    mockRepository({ codexCommitMessage, codexCancel });
    const onWritten = vi.fn<(message: CommitMessage) => void>();
    const action = writeCommitAction("/r", "plan", 1, {
      current: EMPTY,
      onWritten,
    });

    const run = action.run("");
    await vi.waitFor(() => expect(codexCommitMessage).toHaveBeenCalled());
    action.cancel?.();

    expect(await run).toEqual({ title: "Codex stopped", tone: "warn" });
    expect(codexCancel).toHaveBeenCalledOnce();
    expect(onWritten).not.toHaveBeenCalled();
  });

  it("waits for the default branch before it writes a pull request", () => {
    const action = writePullAction("/r", "", "plan", {
      current: { title: "", body: "" },
      onWritten: () => {},
    });

    expect(action.blocked).toBe("Wait for the default branch.");
  });
});
