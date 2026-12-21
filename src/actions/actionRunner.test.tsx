import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/renderWithProviders";

import { ActionButton } from "./ActionButton";
import { defineAction } from "./defineAction";

/** An action that runs until `finish` is called. */
function slowAction(cancel?: () => void) {
  let finish = () => {};
  const action = defineAction({
    id: "test.slow",
    label: "Scan the sector",
    group: "View",
    cancel,
    run: () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  });
  return { action, finish: () => finish() };
}

const quick = defineAction({
  id: "test.quick",
  label: "Ping the probe",
  group: "View",
  run: () => {},
});

describe("action runner", () => {
  it("tells why a second action does not start while one runs", async () => {
    const slow = slowAction();
    renderWithProviders(
      <>
        <ActionButton action={slow.action} />
        <ActionButton action={quick} />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Scan the sector" }));
    fireEvent.click(screen.getByRole("button", { name: "Ping the probe" }));

    expect(
      await screen.findByText(
        "Scan the sector runs now. Wait for its result, then try again.",
      ),
    ).toBeInTheDocument();
    slow.finish();
  });

  it("shows a Cancel button in the progress of an action that can stop", async () => {
    const cancel = vi.fn<() => void>();
    const slow = slowAction(cancel);
    renderWithProviders(<ActionButton action={slow.action} />);

    fireEvent.click(screen.getByRole("button", { name: "Scan the sector" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(cancel).toHaveBeenCalledOnce();
    slow.finish();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Scan the sector" }),
      ).toBeEnabled(),
    );
  });
});
