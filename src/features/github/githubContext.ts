import { createContext, useContext } from "react";

/** Opens the GitHub dialogs. */
export interface GitHubApi {
  openSignIn(): void;
  openClone(): void;
  /** Opens the dialog of a new pull request from the current branch of the repository at `path`. */
  openCreatePull(path: string): void;
}

export const GitHubContext = createContext<GitHubApi | null>(null);

export function useGitHub(): GitHubApi {
  const api = useContext(GitHubContext);
  if (!api) throw new Error("useGitHub must be inside GitHubProvider.");
  return api;
}
