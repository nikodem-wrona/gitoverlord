import { CodexOptions } from "@/features/codex";
import { GitHubAppOptions } from "@/features/github";
import { Button, Dialog } from "@/hud";

import styles from "./OptionsDialog.module.css";

/** The options of the application. Each section saves its own options. */
export function OptionsDialog({ onClose }: { onClose(): void }) {
  return (
    <Dialog
      title="Options"
      onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className={styles.sections}>
        <GitHubAppOptions onSaved={onClose} />
        <CodexOptions />
      </div>
    </Dialog>
  );
}
