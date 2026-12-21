import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useMemo, useState } from "react";

import { useRegisterActions } from "@/actions";

import { accountActions } from "./accountActions";
import { CloneDialog } from "./CloneDialog";
import { CreatePullDialog } from "./CreatePullDialog";
import { type GitHubApi, GitHubContext } from "./githubContext";
import { useGitHubAccount } from "./queries";
import { SignInDialog } from "./SignInDialog";

interface GitHubProviderProps {
  /** Opens a repository after a clone. */
  onCloned(path: string): void;
  children: ReactNode;
}

/** The open dialog. A new pull request has the path of its repository. */
type OpenDialog =
  | { kind: "signIn" }
  | { kind: "clone" }
  | { kind: "createPull"; path: string }
  | null;

/** Holds the GitHub dialogs, and puts the GitHub actions in the command palette. */
export function GitHubProvider({ onCloned, children }: GitHubProviderProps) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const client = useQueryClient();
  const account = useGitHubAccount().data;
  const api = useMemo<GitHubApi>(
    () => ({
      openSignIn: () => setDialog({ kind: "signIn" }),
      openClone: () => setDialog({ kind: "clone" }),
      openCreatePull: (path) => setDialog({ kind: "createPull", path }),
    }),
    [],
  );
  const close = () => setDialog(null);
  useRegisterActions(accountActions(api, client, account));

  return (
    <GitHubContext value={api}>
      {children}
      {dialog?.kind === "signIn" && <SignInDialog onClose={close} />}
      {dialog?.kind === "clone" && (
        <CloneDialog
          onClose={close}
          onCloned={onCloned}
          onSignIn={api.openSignIn}
        />
      )}
      {dialog?.kind === "createPull" && (
        <CreatePullDialog path={dialog.path} onClose={close} />
      )}
    </GitHubContext>
  );
}
