import type { CommitMessage, MockCommandHandlers, PullDraft } from "@/ipc";

import { currentBranch, type DemoRepository, reject } from "./demoRepository";

type CodexHandlers = Pick<
  MockCommandHandlers,
  "codexStatus" | "codexCommitMessage" | "codexPullRequest" | "codexCancel"
>;

/** The demo Codex is signed in with ChatGPT, and writes from the names of the files. */
export function codexHandlers(repo: DemoRepository): CodexHandlers {
  return {
    codexStatus: () => "plan",
    codexCommitMessage: () => commitMessage(repo),
    codexPullRequest: ({ base }) => pullDraft(repo, base),
    // The demo Codex answers at once, so there is nothing to stop.
    codexCancel: () => undefined,
  };
}

function commitMessage(repo: DemoRepository): CommitMessage | Promise<never> {
  const paths = repo.tree.staged.map((file) => file.path);
  const [first] = paths;
  if (first === undefined) return reject("Stage a change first.");
  const others = paths.length > 1 ? ` and ${paths.length - 1} more files` : "";
  return {
    summary: `Update ${first}${others}`,
    description: `The demo Codex wrote this message from the staged files:\n${paths.map((path) => `- ${path}`).join("\n")}`,
  };
}

function pullDraft(
  repo: DemoRepository,
  base: string,
): PullDraft | Promise<never> {
  const branch = currentBranch(repo);
  if (!branch) return reject("Switch to a branch that has a commit.");
  return {
    title: `Merge ${branch.name} into ${base}`,
    body: `The demo Codex wrote this description.\n\n- Changes of \`${branch.name}\``,
  };
}
