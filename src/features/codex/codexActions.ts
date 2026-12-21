import { type Action, defineAction } from "@/actions";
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

/** Writes a commit message for the staged changes. `onWritten` gets the message. */
export function writeCommitAction(
  path: string,
  status: CodexStatus | undefined,
  staged: number,
  onWritten: (message: CommitMessage) => void,
): Action {
  return defineAction({
    id: "codex.commitMessage",
    label: "Write the commit message with Codex",
    group: "Commit",
    blocked:
      codexBlocked(status) ??
      (staged === 0 ? "Stage a change first." : undefined),
    run: async () => {
      const message = await unwrap(commands.codexCommitMessage(path));
      onWritten(message);
      return { title: "Codex wrote the message", message: message.summary };
    },
  });
}

/** Writes the title and the description of a pull request into `base`. */
export function writePullAction(
  path: string,
  base: string,
  status: CodexStatus | undefined,
  onWritten: (draft: PullDraft) => void,
): Action {
  return defineAction({
    id: "codex.pullRequest",
    label: "Write the pull request with Codex",
    group: "GitHub",
    blocked: codexBlocked(status),
    run: async () => {
      const draft = await unwrap(commands.codexPullRequest(path, base));
      onWritten(draft);
      return { title: "Codex wrote the pull request", message: draft.title };
    },
  });
}
