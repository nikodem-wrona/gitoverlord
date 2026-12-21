import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { type Action, ActionButton } from "@/actions";
import { useCodexStatus, writePullAction } from "@/features/codex";
import { useBranches } from "@/features/repository";
import { Button, Dialog, TextField } from "@/hud";

import styles from "./GitHub.module.css";
import { createBlocked, type PullText, submitPullAction } from "./pullActions";
import { usePullRequests } from "./queries";

const EMPTY: PullText = { title: "", body: "" };

interface CreatePullDialogProps {
  path: string;
  onClose(): void;
}

/** The title and the description of a new pull request. Codex can write them. */
export function CreatePullDialog({ path, onClose }: CreatePullDialogProps) {
  const client = useQueryClient();
  const list = usePullRequests(path, true).data;
  const branch = useBranches(path).data?.find((entry) => entry.current);
  const [text, setText] = useState<PullText>(EMPTY);
  const base = list?.defaultBranch ?? "";
  const blocked = createBlocked(list, branch);

  const submit = submitPullAction(client, path, base, text, onClose);
  const write = usePullWriter(path, base, blocked, text, setText);
  const footer = (
    <>
      <Button onClick={onClose}>Cancel</Button>
      <ActionButton
        action={blocked ? { ...submit, blocked } : submit}
        variant="primary"
        text="Create"
      />
    </>
  );

  return (
    <Dialog
      title={`Pull request: ${branch?.name ?? "branch"} into ${base}`}
      onClose={onClose}
      footer={footer}
    >
      <div className={styles.options}>
        <TextField
          label="Title"
          value={text.title}
          onChange={(title) => setText((old) => ({ ...old, title }))}
          placeholder="Add the sync panel"
        />
        <TextField
          label="Description"
          rows={10}
          value={text.body}
          onChange={(body) => setText((old) => ({ ...old, body }))}
          placeholder="Say what the pull request changes and why. This is optional."
        />
        {write && (
          <div className={styles.buttons}>
            <ActionButton action={write} text="Write with Codex" />
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** The action that writes the text with Codex. `undefined` without Codex. */
function usePullWriter(
  path: string,
  base: string,
  blocked: string | undefined,
  current: PullText,
  onWritten: (text: PullText) => void,
): Action | undefined {
  const codex = useCodexStatus().data;
  if (codex === undefined || codex === "missing") return undefined;
  const write = writePullAction(path, base, codex, { current, onWritten });
  return blocked ? { ...write, blocked } : write;
}
