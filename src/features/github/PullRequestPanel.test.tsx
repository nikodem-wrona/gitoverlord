import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createDemoHandlers, SAMPLE_SUMMARY } from "@/demo";
import { type MockCommandHandlers, mockCommands } from "@/ipc";
import { mockRepository } from "@/test/mockRepository";

import { PullRequestPanel } from "./PullRequestPanel";
import { ACCOUNT, renderWithGitHub } from "./testing";

const PATH = SAMPLE_SUMMARY.path;

function renderPanel() {
  renderWithGitHub(<PullRequestPanel title="Pull requests" repoPath={PATH} />);
}

async function openCreateDialog() {
  renderPanel();
  const create = await screen.findByRole("button", {
    name: "Create a pull request…",
  });
  await waitFor(() => expect(create).toBeEnabled());
  fireEvent.click(create);
  await screen.findByRole("dialog");
}

const createButton = () =>
  screen.getByRole("button", { name: "Open the pull request into main" });

describe("PullRequestPanel", () => {
  it("lists the pull requests with their checks, and opens one on GitHub", async () => {
    const openGithubPage = vi.fn<MockCommandHandlers["openGithubPage"]>(
      () => null,
    );
    mockRepository({ githubAccount: () => ACCOUNT, openGithubPage });
    renderPanel();

    const grid = await screen.findByRole("grid", { name: "Pull requests" });
    const failing = within(grid).getByText("39").closest("tr");
    expect(failing).toHaveTextContent("Failing");
    expect(within(grid).getByText(/sweep the radar · Draft/)).toBeVisible();

    fireEvent.click(within(grid).getByText("feat: add the HUD kit"));
    fireEvent.click(screen.getByRole("button", { name: "Open #42 on GitHub" }));

    await waitFor(() =>
      expect(openGithubPage).toHaveBeenCalledWith({
        url: "https://github.com/gitoverlord/gitoverlord/pull/42",
      }),
    );
  });

  it("creates a pull request with a title and a description", async () => {
    // The spy keeps the demo handler, so the new pull request shows in the list.
    const handlers = createDemoHandlers();
    const githubCreatePullRequest = vi.fn<
      MockCommandHandlers["githubCreatePullRequest"]
    >(handlers.githubCreatePullRequest);
    mockCommands({
      ...handlers,
      githubAccount: () => ACCOUNT,
      githubCreatePullRequest,
    });
    await openCreateDialog();

    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Title" }), {
      target: { value: "feat: tune the HUD" },
    });
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Description" }),
      { target: { value: "Tunes *the HUD*." } },
    );
    fireEvent.click(createButton());

    const grid = screen.getByRole("grid", { name: "Pull requests" });
    expect(await within(grid).findByText("feat: tune the HUD")).toBeVisible();
    expect(screen.getAllByText("Pull request #43 opened")).not.toHaveLength(0);
    expect(githubCreatePullRequest).toHaveBeenCalledWith(
      expect.objectContaining({ body: "Tunes *the HUD*.", base: "main" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets Codex write the pull request", async () => {
    mockRepository({ githubAccount: () => ACCOUNT });
    await openCreateDialog();

    const write = await screen.findByRole("button", {
      name: "Write the pull request with Codex",
    });
    await waitFor(() => expect(write).toBeEnabled());
    fireEvent.click(write);

    const field = (name: string) =>
      screen.getByRole<HTMLTextAreaElement>("textbox", { name });
    await waitFor(() =>
      expect(field("Title").value).toMatch(/^Merge .+ into main$/),
    );
    expect(field("Description").value).toContain("demo Codex");
  });

  it("needs a title, and hides Codex when it is not installed", async () => {
    mockRepository({
      githubAccount: () => ACCOUNT,
      codexStatus: () => "missing",
    });
    await openCreateDialog();

    expect(createButton()).toBeDisabled();
    expect(createButton()).toHaveAttribute("title", "Write a title first.");
    expect(
      screen.queryByRole("button", { name: /with Codex/ }),
    ).not.toBeInTheDocument();
  });

  it("asks for a sign-in when the user is not signed in", async () => {
    mockRepository();
    renderPanel();

    expect(await screen.findByText("Not signed in")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Sign in to GitHub" }));
    expect(
      screen.getByRole("dialog", { name: "Sign in to GitHub" }),
    ).toBeVisible();
  });

  it("tells the user when the repository has no GitHub remote", async () => {
    mockRepository({
      githubAccount: () => ACCOUNT,
      githubPullRequests: () => null,
    });
    renderPanel();

    expect(await screen.findByText("No GitHub remote")).toBeVisible();
  });
});
