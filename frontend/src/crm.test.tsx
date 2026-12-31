// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dashboardGroups, MonthlyValues } from "./dashboard";
import { dateLabel, money, movePreview, stages, summarize, type Board, type Deal, type FeedItem, type Workspace } from "./model";
import { persistMove } from "./pipeline";
import { DeleteForm, RecordForm } from "./record-forms";
import { RecordList } from "./records";

const today = "2026-06-26";
const first: Deal = { id: 1, name: "Pilot", organization_id: 1, main_contact_id: 1, stage: "New", position: 0, revision: "a".repeat(64),
  value_cents: 500, probability: 12, expected_close: "2026-06-25", actual_close: null, late: true };
const second: Deal = { ...first, id: 2, name: "Expansion", position: 1, value_cents: 12505, expected_close: "2026-11-02", late: false };
const workspace: Workspace = {
  today, profile: { id: 1, name: "Morgan Lee" },
  organizations: [
    { id: 1, name: "Atlas", website: "", notes: "", industry: "Construction" },
    { id: 2, name: "Juniper", website: "", notes: "", industry: "Retail" },
  ],
  contacts: [
    { id: 1, organization_id: 1, name: "Nina", email: "nina@atlas.test", status: "Customer", phone: "", job_title: "" },
    { id: 2, organization_id: 2, name: "Owen", email: "owen@juniper.test", status: "Lead", phone: "", job_title: "" },
  ],
  deals: [first, second],
};
const empty = summarize([]);
const board: Board = { deals: [first, second], open: summarize([first, second]),
  stages: { New: summarize([first, second]), Qualified: empty, Proposal: empty, Negotiation: empty, Won: empty, Lost: empty } };
const noAction = async () => {};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

beforeEach(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); },
    });
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("searches visible identifiers and combines contact status with search", () => {
  render(<MemoryRouter><RecordList kind="contacts" workspace={workspace} refresh={noAction} /></MemoryRouter>);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "@atlas.test" } });
  expect(rows()).toHaveLength(1);
  expect(rows()[0].textContent).toContain("Nina");
  fireEvent.change(screen.getByLabelText("Contact status"), { target: { value: "Lead" } });
  expect(rows()).toHaveLength(0);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Juniper" } });
  expect(rows()[0].textContent).toContain("Owen");
});

it("sorts deals by date and number, and renders text for a late deal", () => {
  render(<MemoryRouter><RecordList kind="deals" workspace={workspace} refresh={noAction} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /^Value$/ }));
  expect(rows()[0].textContent).toContain("Pilot");
  fireEvent.click(screen.getByRole("button", { name: "Expected close" }));
  expect(rows()[0].textContent).toContain("Jun 25");
  fireEvent.click(screen.getByRole("button", { name: "Expected close" }));
  expect(rows()[0].textContent).toContain("Nov 2");
  expect(screen.getByText("Late")).toBeTruthy();
});

it("limits main contacts and clears the old contact when organization changes", () => {
  render(<RecordForm kind="deals" record={first} workspace={workspace} refresh={noAction} onClose={() => {}} />);
  const contact = screen.getByLabelText("Main contact") as HTMLSelectElement;
  expect(contact.value).toBe("1");
  expect(within(contact).queryByText("Owen")).toBeNull();
  fireEvent.change(screen.getByLabelText("Organization"), { target: { value: "2" } });
  expect(contact.value).toBe("0");
  expect(within(contact).getByText("Owen")).toBeTruthy();
});

it("keeps typed values on validation errors and shows delete impact", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ detail: "Check organization." }, 422))
    .mockResolvedValueOnce(json({ removed: { contacts: [{ id: 1, name: "Nina" }], activities: [{ id: 2, name: "Call notes" }] }, cleared: [{ id: 1, name: "Pilot" }], token: "test" })));
  const form = render(<RecordForm kind="organizations" workspace={workspace} refresh={noAction} onClose={() => {}} />);
  const name = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "New supplier" } });
  fireEvent.click(screen.getByRole("button", { name: "Add organization" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Check organization");
  expect(name.value).toBe("New supplier");
  form.unmount();
  render(<DeleteForm path="contacts/1" name="Nina" refresh={noAction} onClose={() => {}} />);
  expect(await screen.findByText("Call notes")).toBeTruthy();
  expect(screen.getByText("Main contact links to clear")).toBeTruthy();
  expect(screen.getByText("Pilot")).toBeTruthy();
});

describe("pipeline preview", () => {
  it("supports insertion before a card, at end, and into an empty lane", () => {
    expect(movePreview(board, 2, "New", 1, today).deals.map((deal) => deal.id)).toEqual([2, 1]);
    expect(movePreview(board, 1, "New", null, today).deals.map((deal) => deal.id)).toEqual([2, 1]);
    const preview = movePreview(board, 1, "Proposal", null, today);
    expect(preview.stages.Proposal).toEqual({ count: 1, value_cents: 500, weighted_cents: 250 });
    expect(preview.open.weighted_cents).toBe(1751);
    expect(movePreview(preview, 1, "Won", null, today).deals.find((deal) => deal.id === 1)?.late).toBe(false);
    expect(Object.keys(preview.stages)).toEqual(stages);
  });

  it("shows tentative totals immediately and restores the original board on failure", async () => {
    const set = vi.fn();
    const task = persistMove(board, 1, { stage: "Won", before: null }, today, set, async () => {
      expect(set.mock.calls[0][0].open.count).toBe(1);
      throw new Error("Save failed");
    });
    await expect(task).rejects.toThrow("Save failed");
    expect(set.mock.lastCall?.[0]).toBe(board);
  });
});

it("groups unfinished follow-ups and displays accessible chart values", () => {
  const groups = dashboardGroups([
    { follow_up: today, done: 0, id: 1 },
    { follow_up: "2026-06-25", done: 0, id: 2 },
    { follow_up: "2026-06-24", done: 1, id: 3 },
  ] as FeedItem[], today);
  expect(groups.map((group) => group.rows.map((row) => row.id))).toEqual([[2], [1]]);
  render(<MonthlyValues revenue months={[{ month: today.slice(0, 7) + "-01", count: 2, value_cents: 12505 }]} />);
  fireEvent.click(screen.getByText("View monthly values"));
  const table = screen.getByRole("table", { name: "Won revenue" });
  expect(table.textContent).toContain("US$125.05");
  expect(dateLabel(today)).toBe("Jun 26");
  expect(money(2500)).toBe("US$25");
});
