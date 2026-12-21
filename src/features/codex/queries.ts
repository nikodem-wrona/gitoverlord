import { useQuery } from "@tanstack/react-query";

import { commands, unwrap } from "@/ipc";

/** The cache keys of Codex. They do not start with the repository key, so a change on the disk does not ask again. */
export const codexKeys = {
  status: ["codex", "status"],
} as const;

/** Whether `codex` is installed, and how it signs in. */
export function useCodexStatus() {
  return useQuery({
    queryKey: codexKeys.status,
    queryFn: () => unwrap(commands.codexStatus()),
  });
}
