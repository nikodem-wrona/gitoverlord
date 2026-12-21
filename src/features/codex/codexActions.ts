import { type Action, type ActionSpec, defineAction } from "@/actions";
import {
  type CodexStatus,
  commands,
  type CommitMessage,
  type PullDraft,
  unwrap,
} from "@/ipc";

/** The reason why Codex cannot write now. `undefined` when it can. */
export function codexBlocked(
  status: CodexStatus | undefined,
): string | undefined {
  if (status === undefined) return "Looking for Codex.";
  if (status === "missing") return "Install Codex, then run codex login.";
  if (status === "signedOut") return "Run codex login to sign in to Codex.";
  return undefined;
}

/** The text in the fields before Codex writes, and the function that fills them. */
export interface CodexTarget<T> {
  current: T;
  onWritten(text: T): void;
}

/** Writes a commit message for the staged changes into `target`. */
export function writeCommitAction(
  path: string,
  status: CodexStatus | undefined,
  staged: number,
  target: CodexTarget<CommitMessage>,
): Action {
  return codexAction({
    id: "codex.commitMessage",
    label: "Write the commit message with Codex",
    group: "Commit",
    blocked:
      codexBlocked(status) ??
      (staged === 0 ? "Stage a change first." : undefined),
    typed: target.current.summary + target.current.description,
    target,
    write: () => unwrap(commands.codexCommitMessage(path)),
    result: (message) => ({
      title: "Codex wrote the message",
      message: message.summary,
    }),
  });
}

/** Writes the title and the description of a pull request into `base`. */
export function writePullAction(
  path: string,
  base: string,
  status: CodexStatus | undefined,
  target: CodexTarget<PullDraft>,
): Action {
  return codexAction({
    id: "codex.pullRequest",
    label: "Write the pull request with Codex",
    group: "GitHub",
    blocked:
      codexBlocked(status) ??
      (base === "" ? "Wait for the default branch." : undefined),
    typed: target.current.title + target.current.body,
    target,
    write: () => unwrap(commands.codexPullRequest(path, base)),
    result: (draft) => ({
      title: "Codex wrote the pull request",
      message: draft.title,
    }),
  });
}

interface CodexSpec<T> extends Pick<
  ActionSpec,
  "id" | "label" | "group" | "blocked"
> {
  /** The text that the user typed. Codex asks before it replaces a text. */
  typed: string;
  target: CodexTarget<T>;
  write(): Promise<T>;
  result(text: T): { title: string; message: string };
}

/**
 * An action that asks Codex for a text, and puts it in the fields. The run can
 * be cancelled, and Undo puts the old text back.
 */
function codexAction<T>(spec: CodexSpec<T>): Action {
  const { typed, target, write, result, ...fields } = spec;
  const previous = target.current;
  let cancelled = false;
  return defineAction({
    ...fields,
    confirm:
      typed.trim() === ""
        ? undefined
        : {
            title: "Replace the text?",
            message:
              "Codex writes a new text in place of the text that you typed. Undo puts it back.",
            confirm: "Replace",
          },
    cancel: () => {
      cancelled = true;
      void commands.codexCancel();
    },
    run: async () => {
      cancelled = false;
      try {
        const text = await write();
        target.onWritten(text);
        return { ...result(text), undo: () => restore(target, previous) };
      } catch (error) {
        if (cancelled) return { title: "Codex stopped", tone: "warn" };
        throw error;
      }
    },
  });
}

function restore<T>(target: CodexTarget<T>, previous: T): Promise<void> {
  target.onWritten(previous);
  return Promise.resolve();
}
