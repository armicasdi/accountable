// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Accountable } from "./app";
import { api } from "./api";
import { Dashboard, dashboardGroups, MonthlyValues } from "./dashboard";
import {
  dateLabel,
  money,
  movePreview,
  stages,
  summarize,
  type Board,
  type Deal,
  type DashboardData,
  type FeedItem,
  type Workspace,
} from "./model";
import { Pipeline, persistMove } from "./pipeline";
import { DeleteForm, RecordForm } from "./record-forms";
import { RecordDetail, RecordList } from "./records";

const today = "2026-06-26";
const first: Deal = {
  id: 1,
  name: "Pilot",
  organization_id: 1,
  main_contact_id: 1,
  stage: "New",
  position: 0,
  revision: "a".repeat(64),
  value_cents: 500,
  probability: 12,
  expected_close: "2026-06-25",
  actual_close: null,
  late: true,
};
const second: Deal = {
  ...first,
  id: 2,
  name: "Expansion",
  position: 1,
  value_cents: 12505,
  expected_close: "2026-11-02",
  late: false,
};
const workspace: Workspace = {
  today,
  profile: { id: 1, name: "Morgan Lee" },
  organizations: [
    { id: 1, name: "Atlas", website: "", notes: "", industry: "Construction" },
    { id: 2, name: "Juniper", website: "", notes: "", industry: "Retail" },
  ],
  contacts: [
    {
      id: 1,
      organization_id: 1,
      name: "Nina",
      email: "nina@atlas.test",
      status: "Customer",
      phone: "",
      job_title: "",
    },
    {
      id: 2,
      organization_id: 2,
      name: "Owen",
      email: "owen@juniper.test",
      status: "Lead",
      phone: "",
      job_title: "",
    },
  ],
  deals: [first, second],
};
const empty = summarize([]);
const board: Board = {
  deals: [first, second],
  open: summarize([first, second]),
  stages: {
    New: summarize([first, second]),
    Qualified: empty,
    Proposal: empty,
    Negotiation: empty,
    Won: empty,
    Lost: empty,
  },
};
const noAction = async () => {};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const rows = () =>
  within(screen.getByRole("table")).getAllByRole("row").slice(1);

beforeEach(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute("open", "");
      },
    });
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.theme;
  window.localStorage.clear();
});

it("switches the whole app between dark and light while the workspace loads", () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  render(
    <MemoryRouter>
      <Accountable />
    </MemoryRouter>,
  );
  expect(screen.getByRole("status").textContent).toContain(
    "Loading Accountable",
  );
  fireEvent.click(
    screen.getByRole("switch", { name: "Dark mode", checked: false }),
  );
  expect(
    screen.getByRole("switch", { name: "Dark mode", checked: true }),
  ).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("dark");
  fireEvent.click(
    screen.getByRole("switch", { name: "Dark mode", checked: true }),
  );
  expect(
    screen.getByRole("switch", { name: "Dark mode", checked: false }),
  ).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("light");
});

it("searches visible identifiers and combines contact status with search", () => {
  render(
    <MemoryRouter>
      <RecordList kind="contacts" workspace={workspace} refresh={noAction} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "@atlas.test" },
  });
  expect(rows()).toHaveLength(1);
  expect(rows()[0].textContent).toContain("Nina");
  fireEvent.change(screen.getByLabelText("Contact status"), {
    target: { value: "Lead" },
  });
  expect(rows()).toHaveLength(0);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Juniper" },
  });
  expect(rows()[0].textContent).toContain("Owen");
});

it("sorts deals by date and number, and renders text for a late deal", () => {
  render(
    <MemoryRouter>
      <RecordList kind="deals" workspace={workspace} refresh={noAction} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Value$/ }));
  expect(rows()[0].textContent).toContain("Pilot");
  fireEvent.click(screen.getByRole("button", { name: "Expected close" }));
  expect(rows()[0].textContent).toContain("Jun 25");
  fireEvent.click(screen.getByRole("button", { name: "Expected close" }));
  expect(rows()[0].textContent).toContain("Nov 2");
  expect(screen.getByText("Late")).toBeTruthy();
});

it("limits main contacts and clears the old contact when organization changes", () => {
  render(
    <RecordForm
      kind="deals"
      record={first}
      workspace={workspace}
      refresh={noAction}
      onClose={() => {}}
    />,
  );
  const contact = screen.getByLabelText("Main contact") as HTMLSelectElement;
  expect(contact.value).toBe("1");
  expect(within(contact).queryByText("Owen")).toBeNull();
  fireEvent.change(screen.getByLabelText("Organization"), {
    target: { value: "2" },
  });
  expect(contact.value).toBe("0");
  expect(within(contact).getByText("Owen")).toBeTruthy();
});

it("keeps typed values on validation errors and shows delete impact", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(json({ detail: "Check organization." }, 422))
      .mockResolvedValueOnce(
        json({
          removed: {
            contacts: [{ id: 1, name: "Nina" }],
            activities: [{ id: 2, name: "Call notes" }],
          },
          cleared: [{ id: 1, name: "Pilot" }],
          token: "test",
        }),
      ),
  );
  const form = render(
    <RecordForm
      kind="organizations"
      workspace={workspace}
      refresh={noAction}
      onClose={() => {}}
    />,
  );
  const name = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "New supplier" } });
  fireEvent.click(screen.getByRole("button", { name: "Add organization" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Check organization",
  );
  expect(name.value).toBe("New supplier");
  form.unmount();
  render(
    <DeleteForm
      path="contacts/1"
      name="Nina"
      refresh={noAction}
      onClose={() => {}}
    />,
  );
  expect(await screen.findByText("Call notes")).toBeTruthy();
  expect(screen.getByText("Main contact links to clear")).toBeTruthy();
  expect(screen.getByText("Pilot")).toBeTruthy();
});

describe("pipeline preview", () => {
  it("supports insertion before a card, at end, and into an empty lane", () => {
    expect(
      movePreview(board, 2, "New", 1, today).deals.map((deal) => deal.id),
    ).toEqual([2, 1]);
    expect(
      movePreview(board, 1, "New", null, today).deals.map((deal) => deal.id),
    ).toEqual([2, 1]);
    const preview = movePreview(board, 1, "Proposal", null, today);
    expect(preview.stages.Proposal).toEqual({
      count: 1,
      value_cents: 500,
      weighted_cents: 250,
    });
    expect(preview.open.weighted_cents).toBe(1751);
    expect(
      movePreview(preview, 1, "Won", null, today).deals.find(
        (deal) => deal.id === 1,
      )?.late,
    ).toBe(false);
    expect(Object.keys(preview.stages)).toEqual(stages);
  });

  it("shows tentative totals immediately and restores the original board on failure", async () => {
    const set = vi.fn();
    const task = persistMove(
      board,
      1,
      { stage: "Won", before: null },
      today,
      set,
      async () => {
        expect(set.mock.calls[0][0].open.count).toBe(1);
        throw new Error("Save failed");
      },
    );
    await expect(task).rejects.toThrow("Save failed");
    expect(set.mock.lastCall?.[0]).toBe(board);
  });
});

it("groups unfinished follow-ups and displays accessible chart values", () => {
  const groups = dashboardGroups(
    [
      { follow_up: today, done: 0, id: 1 },
      { follow_up: "2026-06-25", done: 0, id: 2 },
      { follow_up: "2026-06-24", done: 1, id: 3 },
    ] as FeedItem[],
    today,
  );
  expect(groups.map((group) => group.rows.map((row) => row.id))).toEqual([
    [2],
    [1],
  ]);
  render(
    <MonthlyValues
      revenue
      months={[
        { month: today.slice(0, 7) + "-01", count: 2, value_cents: 12505 },
      ]}
    />,
  );
  fireEvent.click(screen.getByText("View monthly values"));
  const table = screen.getByRole("table", { name: "Won revenue" });
  expect(table.textContent).toContain("US$125.05");
  expect(dateLabel(today)).toBe("Jun 26");
  expect(money(2500)).toBe("US$25");
});

const task: FeedItem = {
  id: 1,
  source: "activity",
  type: "Call",
  description: "Confirm the quote",
  occurred_at: today + "T10:00:00",
  follow_up: today,
  done: 0,
  contact_id: 1,
  deal_id: null,
  owner_kind: "contacts",
  owner_id: 1,
  owner_name: "Nina",
};

const dashboard: DashboardData = {
  today,
  open: board.open,
  funnel: { New: board.open.value_cents },
  months: [{ month: "2026-06-01", value_cents: 500, count: 1 }],
  followups: [task],
  recent: [
    task,
    { ...task, id: 2, type: "Email" },
    { ...task, id: 3, type: "Note" },
    { ...task, id: 4, source: "stage", description: "Moved to New" },
  ],
};

function mockApi(handlers: Record<string, (init: RequestInit) => Response>) {
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const key = (init.method ?? "GET") + " " + url.replace(/^\/api\//, "");
    const handler = handlers[key];
    if (!handler) throw new Error("Unexpected request: " + key);
    return handler(init);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it("retries workspace loading and refreshes the local profile after a save", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  let name = workspace.profile.name;
  let workspaceAttempts = 0;
  mockApi({
    "GET workspace": () =>
      ++workspaceAttempts === 1 || workspaceAttempts === 3
        ? json({ detail: "Workspace unavailable" }, 503)
        : json({ ...workspace, profile: { ...workspace.profile, name } }),
    "GET dashboard": () => json(dashboard),
    "PUT profile": ({ body }) => {
      name = JSON.parse(String(body)).name;
      return json({ id: 1, name });
    },
  });
  render(
    <MemoryRouter>
      <Accountable />
    </MemoryRouter>,
  );
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Workspace unavailable",
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  fireEvent.click(await screen.findByRole("button", { name: /Morgan Lee/ }));
  const dialog = screen.getByRole("dialog", { name: "Local profile" });
  fireEvent.change(within(dialog).getByLabelText("Display name"), {
    target: { value: "Jamie Lee" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save profile" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Changes were saved",
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: /Jamie Lee/ })).toBeTruthy();
});

it("renders dashboard activity and chart values, completes a follow-up, and logs a call", async () => {
  let followups = dashboard.followups;
  const fetch = mockApi({
    "GET dashboard": () => json({ ...dashboard, followups }),
    "POST activities/1/complete": () => {
      followups = [];
      return json({ ...task, done: 1 });
    },
    "POST activities": () => json({ id: 5 }, 201),
  });
  render(
    <MemoryRouter>
      <Dashboard workspace={workspace} />
    </MemoryRouter>,
  );
  expect(await screen.findByText("Moved to New")).toBeTruthy();
  expect(screen.getByText("Logged an email")).toBeTruthy();
  expect(
    screen.getByRole("table", { name: "Deals won", hidden: true }).textContent,
  ).toContain("Jun");
  fireEvent.click(
    screen.getByRole("button", { name: "Mark Confirm the quote done" }),
  );
  expect(await screen.findByText("No pending follow-ups.")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Log a call" }));
  const dialog = within(screen.getByRole("dialog", { name: "Log a call" }));
  fireEvent.change(dialog.getByLabelText("Contact or deal"), {
    target: { value: "contacts/1" },
  });
  fireEvent.change(dialog.getByLabelText("Description"), {
    target: { value: "Quote accepted" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Save call" }));
  await screen.findByRole("button", { name: "Log a call" });
  expect(fetch).toHaveBeenCalledWith(
    "/api/activities",
    expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"type":"Call"'),
    }),
  );
});

it("retries the board and uses the Move dialog to save a new deal position", async () => {
  let initialLoad = true;
  let failMove = true;
  let currentBoard = board;
  const moved = movePreview(board, 1, "Won", null, today);
  const fetch = mockApi({
    "GET pipeline": () => {
      if (!initialLoad) return json(currentBoard);
      initialLoad = false;
      return json({ detail: "Board unavailable" }, 503);
    },
    "POST deals/1/move": () => {
      if (!failMove) {
        currentBoard = moved;
        return json(moved);
      }
      failMove = false;
      return json({ detail: "Unable to move deal" }, 409);
    },
    "POST deals": () => json({ id: 3 }, 201),
  });
  const refresh = vi.fn(noAction);
  render(
    <MemoryRouter>
      <Pipeline workspace={workspace} refresh={refresh} />
    </MemoryRouter>,
  );
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Board unavailable",
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  fireEvent.click(await screen.findByRole("button", { name: "Move Pilot" }));
  const dialog = within(screen.getByRole("dialog", { name: "Move Pilot" }));
  fireEvent.change(dialog.getByLabelText("Stage"), {
    target: { value: "Won" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Move deal" }));
  expect((await dialog.findByRole("alert")).textContent).toContain(
    "Unable to move deal",
  );
  expect(
    within(screen.getByRole("region", { name: "New" })).getByText("Pilot"),
  ).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Move deal" }));
  const won = within(screen.getByRole("region", { name: "Won" }));
  expect(await won.findByRole("link", { name: "Pilot" })).toBeTruthy();

  fireEvent.click(won.getByRole("button", { name: "Add deal to Won" }));
  const add = within(screen.getByRole("dialog", { name: "Add deal" }));
  expect((add.getByLabelText("Stage") as HTMLSelectElement).value).toBe("Won");
  fireEvent.change(add.getByLabelText("Name"), {
    target: { value: "Renewal" },
  });
  fireEvent.change(add.getByLabelText("Organization"), {
    target: { value: "1" },
  });
  fireEvent.change(add.getByLabelText("Value in US dollars"), {
    target: { value: "250" },
  });
  fireEvent.change(add.getByLabelText("Expected close date"), {
    target: { value: today },
  });
  fireEvent.click(add.getByRole("button", { name: "Add deal" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Add deal" })).toBeNull(),
  );
  expect(refresh).toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledWith(
    "/api/deals",
    expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"value_cents":25000'),
    }),
  );
});

function renderDetail(kind: "organizations" | "contacts" | "deals", id = 1) {
  return render(
    <MemoryRouter initialEntries={[`/${kind}/${id}`]}>
      <Routes>
        <Route
          path={`/${kind}/:id`}
          element={
            <RecordDetail
              kind={kind}
              workspace={workspace}
              refresh={noAction}
            />
          }
        />
        <Route path={`/${kind}`} element={<h1>Record list</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

it("shows organization links and confirms deletion against the latest preview", async () => {
  let attempts = 0;
  mockApi({
    "GET organizations/1/deletion-impact": () =>
      json({
        token: String(attempts),
        removed: { contacts: [{ id: 1, name: "Related contact" }] },
        cleared: [],
      }),
    "DELETE organizations/1": () =>
      ++attempts === 1
        ? json({ detail: "Linked records changed" }, 409)
        : new Response(null, { status: 204 }),
  });
  renderDetail("organizations");
  expect(screen.getByRole("link", { name: "Nina" }).getAttribute("href")).toBe(
    "/contacts/1",
  );
  expect(screen.getByRole("link", { name: "Pilot" }).getAttribute("href")).toBe(
    "/deals/1",
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = within(screen.getByRole("dialog", { name: "Delete Atlas?" }));
  expect(await dialog.findByText("Related contact")).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Delete" }));
  expect((await dialog.findByRole("alert")).textContent).toContain(
    "Linked records changed",
  );
  fireEvent.click(dialog.getByRole("button", { name: "Delete" }));
  expect(
    await screen.findByRole("heading", { name: "Record list" }),
  ).toBeTruthy();
});

it("loads a contact timeline, completes a follow-up, and edits its activity", async () => {
  let entry = task;
  const fetch = mockApi({
    "GET contacts/1/timeline": () => json([entry]),
    "POST activities/1/complete": () => {
      entry = { ...entry, done: 1 };
      return json(entry);
    },
    "PUT activities/1": () => {
      entry = { ...entry, description: "Quote approved" };
      return json(entry);
    },
  });
  renderDetail("contacts");
  expect(screen.getByRole("link", { name: "Atlas" }).getAttribute("href")).toBe(
    "/organizations/1",
  );
  fireEvent.click(await screen.findByRole("button", { name: "Mark done" }));
  expect(await screen.findByText(/· Done/)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "Edit Confirm the quote" }),
  );
  const dialog = within(screen.getByRole("dialog", { name: "Edit activity" }));
  fireEvent.change(dialog.getByLabelText("Description"), {
    target: { value: "Quote approved" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Quote approved")).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith(
    "/api/activities/1",
    expect.objectContaining({ method: "PUT" }),
  );
});

it("shows deal details and supports editing its stage and probability", async () => {
  mockApi({
    "GET deals/1/timeline": () => json([]),
    "PUT deals/1": () => json(first),
  });
  renderDetail("deals");
  expect(await screen.findByText("No activity yet.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Nina" }).getAttribute("href")).toBe(
    "/contacts/1",
  );
  expect(screen.getByText("Late")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit deal" }));
  const stage = dialog.getByLabelText("Stage");
  const probability = dialog.getByLabelText(
    "Probability (%)",
  ) as HTMLInputElement;
  fireEvent.change(stage, { target: { value: "Qualified" } });
  expect(probability.value).toBe("25");
  expect(probability.disabled).toBe(true);
  fireEvent.change(stage, { target: { value: "New" } });
  expect(probability.value).toBe("12");
  fireEvent.change(probability, { target: { value: "45" } });
  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Edit deal" })).toBeNull(),
  );
});

it("formats API validation errors and sends the local request header on writes", async () => {
  const fetch = mockApi({
    "PUT profile": () =>
      json(
        { detail: [{ loc: ["body", "display_name"], msg: "Required" }] },
        422,
      ),
  });
  await expect(api("profile", "PUT", {})).rejects.toThrow(
    "display name: Required",
  );
  const headers = fetch.mock.calls[0][1].headers as Headers;
  expect(headers.get("X-Accountable-Request")).toBe("1");
});

it("opens the contact editor and deletion preview from the records table", async () => {
  mockApi({
    "PUT contacts/1": () => json(workspace.contacts[0]),
    "GET contacts/1/deletion-impact": () =>
      json({ token: "preview", removed: {}, cleared: [] }),
  });
  const refresh = vi.fn(noAction);
  render(
    <MemoryRouter>
      <RecordList kind="contacts" workspace={workspace} refresh={refresh} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit Nina" }));
  const edit = within(screen.getByRole("dialog", { name: "Edit contact" }));
  fireEvent.change(edit.getByLabelText("Phone"), {
    target: { value: "555-0101" },
  });
  fireEvent.click(edit.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Edit contact" })).toBeNull(),
  );
  expect(refresh).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole("button", { name: "Delete Nina" }));
  const deletion = within(screen.getByRole("dialog", { name: "Delete Nina?" }));
  expect(
    await deletion.findByRole("heading", { name: "Records to delete" }),
  ).toBeTruthy();
  fireEvent.click(deletion.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog", { name: "Delete Nina?" })).toBeNull();
  expect(screen.getByRole("link", { name: "Nina" })).toBeTruthy();
});
