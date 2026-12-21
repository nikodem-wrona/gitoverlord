import { useId } from "react";

import { Button, type Tone } from "@/hud";
import type { CodexStatus } from "@/ipc";

import styles from "./Codex.module.css";
import { useCodexStatus } from "./queries";

const STATUS_TEXT: Record<CodexStatus, string> = {
  missing:
    "Codex is not installed. Install the Codex CLI, then run codex login in a terminal.",
  signedOut:
    "Codex is installed, but not signed in. Run codex login in a terminal.",
  plan: "Codex is signed in with ChatGPT. Your ChatGPT plan pays for each text.",
  apiKey:
    "Codex is signed in with an API key. The OpenAI API bills each text. To use your ChatGPT plan, run codex login.",
};

const STATUS_TONE: Record<CodexStatus, Tone> = {
  missing: "dim",
  signedOut: "warn",
  plan: "ok",
  apiKey: "warn",
};

/** The options section of Codex: whether it can write, and what pays. */
export function CodexOptions() {
  const titleId = useId();
  const status = useCodexStatus();

  return (
    <section className={styles.options} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.heading}>
        Codex
      </h3>
      <p className={styles.text}>
        Codex writes commit messages and pull requests. gitoverlord runs the
        Codex CLI that you signed in to, and sends it the diff only when you ask
        for a text.
      </p>
      <p
        className={styles.text}
        data-tone={status.data ? STATUS_TONE[status.data] : undefined}
        role="status"
      >
        {status.data ? STATUS_TEXT[status.data] : "Looking for Codex."}
      </p>
      <div className={styles.buttons}>
        <Button onClick={() => void status.refetch()}>Check again</Button>
      </div>
    </section>
  );
}
