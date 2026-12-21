import type { QueryClient } from "@tanstack/react-query";

import { type Action, defineAction } from "@/actions";
import {
  type Branch,
  commands,
  type PullList,
  type PullRequest,
  unwrap,
} from "@/ipc";

import type { GitHubApi } from "./githubContext";
import { fromGitHub, githubKeys } from "./queries";

/** Opens the dialog of a new pull request from the current branch into the default branch. */
export function createPullAction(
  api: GitHubApi,
  path: string,
  list: PullList | null | undefined,
  branch: Branch | undefined,
): Action {
  return defineAction({
    id: "github.createPull",
    label: "Create a pull request…",
    group: "GitHub",
    blocked: createBlocked(list, branch),
    run: () => api.openCreatePull(path),
  });
}

/** The text of a new pull request. */
export interface PullText {
  title: string;
  body: string;
}

/** Opens the pull request of `text` from the current branch into `base`. */
export function submitPullAction(
  client: QueryClient,
  path: string,
  base: string,
  text: PullText,
  onDone: () => void,
): Action {
  const title = text.title.trim();
  return defineAction({
    id: "github.submitPull",
    label: `Open the pull request into ${base}`,
    group: "GitHub",
    blocked: title === "" ? "Write a title first." : undefined,
    run: async () => {
      const created = await fromGitHub(
        client,
        commands.githubCreatePullRequest(path, title, text.body.trim(), base),
      );
      void client.invalidateQueries({ queryKey: githubKeys.pulls(path) });
      onDone();
      return {
        title: `Pull request #${created.number} opened`,
        message: title,
      };
    },
  });
}

/** The reason why the current branch cannot get a pull request. */
export function createBlocked(
  list: PullList | null | undefined,
  branch: Branch | undefined,
): string | undefined {
  if (list === undefined) return "Sign in to GitHub first.";
  if (list === null) return "The repository has no GitHub remote.";
  if (!branch) return "Switch to a branch that has a commit.";
  if (!branch.upstream) return "Publish the branch first.";
  if (branch.name === list.defaultBranch) {
    return `Switch from ${branch.name} to the branch with the changes.`;
  }
  return undefined;
}

/** Opens the page of a pull request in the browser. */
export function openPullAction(pull?: PullRequest): Action {
  return defineAction({
    id: `github.openPull:${pull?.number ?? ""}`,
    label: pull ? `Open #${pull.number} on GitHub` : "Open on GitHub",
    group: "GitHub",
    blocked: pull ? undefined : "Select a pull request.",
    run: async () => {
      if (pull) await unwrap(commands.openGithubPage(pull.url));
    },
  });
}
