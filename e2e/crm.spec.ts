import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test as base, type APIRequestContext, type Locator, type Page } from "@playwright/test";

const test = base.extend({
  request: async ({ playwright, baseURL }, use) => {
    const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "X-Accountable-Request": "1" } });
    try { await use(request); }
    finally { await request.dispose(); }
  },
});

type Created = { id: number; name: string };
const python = resolve(".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

async function create(request: APIRequestContext, kind: string, data: Record<string, unknown>): Promise<Created> {
  const response = await request.post(`/api/${kind}`, { data });
  expect(response.status(), await response.text()).toBe(201);
  return response.json();
}

function lane(page: Page, stage: string) {
  return page.getByRole("region", { name: stage, exact: true });
}

function nav(page: Page, name: string) {
  return page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name, exact: true }).click();
}

async function move(page: Page, name: string, stage: string, before?: string) {
  await page.getByRole("button", { name: `Move ${name}`, exact: true }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Stage").selectOption(stage);
  if (before) await dialog.getByLabel("Position").selectOption({ label: `Before ${before}` });
  await dialog.getByRole("button", { name: "Move deal", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(lane(page, stage).getByRole("link", { name, exact: true })).toBeVisible();
}

async function drag(page: Page, name: string, target: Locator) {
  const source = page.getByRole("button", { name: `Drag ${name}`, exact: true });
  await expect(source).toBeEnabled();
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox();
  if (!from) throw new Error("Missing drag source.");
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  try {
    await page.mouse.move(startX - 10, startY, { steps: 3 });
    await target.scrollIntoViewIfNeeded();
    const to = await target.boundingBox();
    if (!to) throw new Error("Missing drop target.");
    await page.mouse.move(to.x + to.width / 2, to.y + Math.min(to.height / 2, 12), { steps: 15 });
  } finally {
    await page.mouse.up();
  }
}

async function previewDelete(page: Page, name: string) {
  await page.getByRole("button", { name: `Delete ${name}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Records to delete" })).toBeVisible();
  return dialog;
}

const consoleErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  consoleErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
});
test.afterEach(async ({ page }) => { expect(consoleErrors.get(page)).toEqual([]); });

test("dark mode applies across pages and remembers either choice after reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Dark mode" });
  const root = page.locator("html");
  await expect(page.getByRole("heading", { name: "Won revenue" })).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await expect(root).toHaveCSS("background-color", "rgb(240, 244, 245)");

  await toggle.press("Space");
  await expect(toggle).toBeChecked();
  await expect(root).toHaveCSS("background-color", "rgb(4, 35, 46)");
  await expect(page.locator(".revenue")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await nav(page, "Pipeline");
  await expect(toggle).toBeChecked();
  const newLane = lane(page, "New");
  await expect(newLane.getByRole("heading")).toHaveCSS("color", "rgb(205, 216, 219)");

  const deal = newLane.getByRole("link").first();
  const dealName = await deal.innerText();
  await deal.click();
  const detail = page.getByRole("heading", { name: dealName, exact: true });
  await expect(detail).toBeVisible();
  await page.reload();
  await expect(detail).toBeVisible();
  await expect(toggle).toBeChecked();
  await expect(root).toHaveCSS("background-color", "rgb(4, 35, 46)");

  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(detail).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await expect(root).toHaveCSS("background-color", "rgb(240, 244, 245)");
});

test("saved dark mode applies before the app loads", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Dark mode" });
  await toggle.click();
  await expect(toggle).toBeChecked();

  const appModule = Promise.withResolvers<void>();
  await page.route(/\/src\/main\.tsx(?:\?|$)/, async (route) => {
    await appModule.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await page.reload({ waitUntil: "commit" });
    await expect(page.locator("html")).toHaveCSS("background-color", "rgb(4, 35, 46)");
    await expect(toggle).toHaveCount(0);
  } finally {
    appModule.resolve();
  }
  await expect(toggle).toBeChecked();
});

test("the sidebar controls remain reachable in a short desktop window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Dark mode" });
  await toggle.click();
  await expect(toggle).toBeChecked();
  const profile = page.getByRole("button", { name: /Local profile/ });
  await profile.scrollIntoViewIfNeeded();
  await expect(profile).toBeInViewport({ ratio: 1 });
  await profile.click();
  await expect(page.getByRole("dialog", { name: "Local profile" })).toBeVisible();
});

test("first session reaches all sections, logs a call and advances a deal", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Follow-ups" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Overdue" })).toBeVisible();
  await page.getByRole("button", { name: "Log a call" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Contact or deal").selectOption({ label: "Nina Reyes" });
  await dialog.getByLabel("Description").fill("Confirmed the site walk.");
  await dialog.getByRole("button", { name: "Save call" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Logged a call").first()).toBeVisible();
  await nav(page, "Pipeline");
  await move(page, "Field team pilot", "Negotiation");
  await page.getByRole("link", { name: "Field team pilot" }).click();
  await expect(page.getByText("Moved from Proposal to Negotiation")).toBeVisible();
  await nav(page, "Dashboard");
  await expect(page.getByText("Moved from Proposal to Negotiation").first()).toBeVisible();
  for (const section of ["Organizations", "Contacts", "Deals"]) {
    await nav(page, section);
    await expect(page.getByRole("heading", { name: section, exact: true })).toBeVisible();
    await expect(page.getByRole("table").getByRole("row").nth(1)).toBeVisible();
  }
});

test("record forms, search, sorting, relationships and local profile", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Acorn Services");
  await dialog.getByLabel("Industry").fill("Services");
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("searchbox").fill("Acorn");
  await expect(page.getByRole("link", { name: "Acorn Services" })).toBeVisible();
  await page.getByRole("button", { name: "Name", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Name" })).toHaveAttribute("aria-sort", "descending");
  await page.getByRole("button", { name: "Edit Acorn Services" }).click();
  await dialog.getByLabel("Industry").fill("Engineering");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("cell", { name: "Engineering" })).toBeVisible();

  await nav(page, "Contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Dana Acorn");
  await dialog.getByRole("combobox", { name: "Organization", exact: true }).selectOption({ label: "Acorn Services" });
  await dialog.getByLabel("Email").fill("dana@acorn.test");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("searchbox").fill("dana@acorn.test");
  await page.getByLabel("Contact status").selectOption("Customer");
  await expect(page.getByText("No contacts match this view.")).toBeVisible();
  await page.getByLabel("Contact status").selectOption("Lead");
  await page.getByRole("button", { name: "Edit Dana Acorn" }).click();
  await dialog.getByRole("combobox", { name: "Status", exact: true }).selectOption("Qualified");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await page.getByLabel("Contact status").selectOption("Qualified");
  await page.getByRole("link", { name: "Dana Acorn" }).click();
  await expect(page.getByRole("link", { name: "Acorn Services" })).toBeVisible();

  await nav(page, "Deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Acorn proposal");
  const organization = dialog.getByRole("combobox", { name: "Organization", exact: true });
  await expect(organization).toHaveJSProperty("required", true);
  await organization.selectOption({ label: "Acorn Services" });
  await expect(dialog.getByLabel("Main contact").locator("option")).toHaveCount(2);
  await dialog.getByLabel("Main contact").selectOption({ label: "Dana Acorn" });
  await dialog.getByLabel("Value in US dollars").fill("1234.56");
  await dialog.getByLabel("Expected close date").fill("2035-09-10");
  await dialog.getByRole("button", { name: "Add deal" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("searchbox").fill("Acorn proposal");
  await page.getByRole("button", { name: "Edit Acorn proposal" }).click();
  await dialog.getByLabel("Value in US dollars").fill("2400");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: "Acorn proposal" }).click();
  await expect(page.getByText("US$2,400")).toBeVisible();
  await expect(page.getByRole("link", { name: "Dana Acorn" })).toBeVisible();

  await page.getByRole("button", { name: /Local profile/ }).click();
  await dialog.getByLabel("Display name").fill("Morgan Acorn");
  await dialog.getByRole("button", { name: "Save profile" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: /Morgan Acorn/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Acorn proposal" })).toBeVisible();
});

test("retrying a failed refresh does not submit a saved record again", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Save and refresh proof");
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/organizations") posts++;
  });
  await page.route("**/api/workspace", (route) => route.fulfill({
    contentType: "application/json", body: "{",
  }), { times: 1 });
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("alert")).toContainText("Changes were saved");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "Save and refresh proof", exact: true })).toHaveCount(1);
  expect(posts).toBe(1);
});

test("deletion previews, cancellation and three cascade types", async ({ page, request }) => {
  const org = await create(request, "organizations", { name: "Cascade Systems" });
  const person = await create(request, "contacts", { name: "Cascade Contact", organization_id: org.id, status: "Lead" });
  const deal = await create(request, "deals", { name: "Cascade Deal", organization_id: org.id, main_contact_id: person.id, value_cents: 500, stage: "New", expected_close: "2035-01-01" });
  await create(request, "activities", { contact_id: person.id, type: "Call", description: "Contact history" });
  await create(request, "activities", { deal_id: deal.id, type: "Note", description: "Preserved deal history" });
  await page.goto("/contacts");
  let dialog = await previewDelete(page, person.name);
  await expect(dialog.getByText("Contact history")).toBeVisible();
  await expect(dialog.getByText("Main contact links to clear")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("link", { name: person.name })).toBeVisible();
  dialog = await previewDelete(page, person.name);
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("link", { name: person.name })).toHaveCount(0);
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByText("No main contact")).toBeVisible();
  await expect(page.getByText("Preserved deal history")).toBeVisible();
  await nav(page, "Deals");
  dialog = await previewDelete(page, deal.name);
  await expect(dialog.getByText("Preserved deal history")).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("link", { name: deal.name })).toHaveCount(0);
  const other = await create(request, "contacts", { name: "Cascade Other", organization_id: org.id, status: "Lead" });
  await page.goto("/organizations");
  dialog = await previewDelete(page, org.name);
  await expect(dialog.getByText(other.name)).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("link", { name: org.name })).toHaveCount(0);
  expect((await request.get(`/api/contacts/${other.id}`)).status()).toBe(404);
});

test("pipeline supports exact drag order, empty lanes, creation, and lateness", async ({ page, request }) => {
  const org = await create(request, "organizations", { name: "Board Works" });
  const data = { organization_id: org.id, value_cents: 240000, stage: "New", expected_close: "2020-06-01" };
  const one = await create(request, "deals", { ...data, name: "Board pilot A" });
  const two = await create(request, "deals", { ...data, name: "Board pilot B" });
  const three = await create(request, "deals", { ...data, name: "Board pilot C" });
  const snapshot = await (await request.get("/api/pipeline")).json();
  for (const deal of snapshot.deals.filter((deal: { stage: string }) => deal.stage === "Lost")) {
    expect((await request.post(`/api/deals/${deal.id}/move`, { data: { stage: "Won" } })).ok()).toBeTruthy();
  }
  await page.goto("/pipeline");
  await expect(lane(page, "New").getByText("Late").first()).toBeVisible();
  await expect(lane(page, "New").getByRole("button", { name: "Add deal to New" })).toBeInViewport({ ratio: 1 });
  await drag(page, three.name, lane(page, "New").locator(`[data-drop="${one.id}"]`));
  await expect(lane(page, "New").getByRole("link", { name: /Board pilot/ })).toHaveText([three.name, one.name, two.name]);
  await drag(page, two.name, lane(page, "New").locator(`[data-drop="${one.id}"]`));
  await expect(lane(page, "New").getByRole("link", { name: /Board pilot/ })).toHaveText([three.name, two.name, one.name]);
  await drag(page, three.name, lane(page, "New").locator('[data-drop="end"]'));
  await expect(lane(page, "New").getByRole("link", { name: /Board pilot/ })).toHaveText([two.name, one.name, three.name]);
  const openValue = await page.locator(".board-summary").innerText();
  await drag(page, one.name, lane(page, "Lost").locator('[data-drop="end"]'));
  await expect(lane(page, "Lost").getByRole("link", { name: one.name })).toBeVisible();
  await expect(page.locator(".board-summary")).not.toHaveText(openValue);
  await page.reload();
  await expect(lane(page, "New").getByRole("link", { name: /Board pilot/ })).toHaveText([two.name, three.name]);
  await page.getByRole("button", { name: "Add deal to Qualified" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Stage")).toHaveValue("Qualified");
  await dialog.getByLabel("Name", { exact: true }).fill("Board pilot D");
  await dialog.getByLabel("Organization").selectOption({ label: org.name });
  await dialog.getByLabel("Value in US dollars").fill("123");
  await dialog.getByLabel("Expected close date").fill("2035-01-01");
  await dialog.getByRole("button", { name: "Add deal" }).click();
  await expect(lane(page, "Qualified").getByRole("link", { name: "Board pilot D" })).toBeVisible();
  await nav(page, "Deals");
  await page.getByRole("searchbox").fill("Board pilot");
  const lost = page.getByRole("row").filter({ hasText: one.name });
  await expect(lost).toContainText("Lost");
  await expect(lost).toContainText("0%");
  await expect(page.getByRole("row").filter({ hasText: two.name })).toContainText("Late");
});

test("activities edit, delete and complete follow-ups on contacts and deals", async ({ page, request }) => {
  const org = await create(request, "organizations", { name: "Activity Co" });
  const person = await create(request, "contacts", { name: "Activity Contact", organization_id: org.id, status: "Lead" });
  const deal = await create(request, "deals", { name: "Activity Deal", organization_id: org.id, value_cents: 500, stage: "New", expected_close: "2035-01-01" });
  for (const [kind, record] of [["contacts", person], ["deals", deal]] as const) {
    await page.goto(`/${kind}/${record.id}`);
    await page.getByRole("button", { name: "Log activity" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Type").selectOption("Email");
    await dialog.getByLabel("Description").fill(`${record.name} notes`);
    await dialog.getByLabel("Follow-up date").fill("2035-01-02");
    await dialog.getByRole("button", { name: "Save activity" }).click();
    await page.getByRole("button", { name: `Edit ${record.name} notes` }).click();
    await dialog.getByLabel("Description").fill(`${record.name} revised`);
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await nav(page, "Dashboard");
    await page.getByRole("button", { name: `Mark ${record.name} revised done` }).click();
    await expect(page.getByRole("button", { name: `Mark ${record.name} revised done` })).toHaveCount(0);
    await page.goto(`/${kind}/${record.id}`);
    await expect(page.getByText("Follow up Jan 2 · Done")).toBeVisible();
    const confirmation = await previewDelete(page, `${record.name} revised`);
    await confirmation.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText(`${record.name} revised`, { exact: true })).toHaveCount(0);
  }
});

test("closing and reopening update actual dates and monthly totals", async ({ page, request }) => {
  const org = await create(request, "organizations", { name: "Revenue Co" });
  const deal = await create(request, "deals", { name: "Revenue deal", organization_id: org.id, value_cents: 98765, stage: "New", expected_close: "2035-01-01" });
  const before = await (await request.get("/api/dashboard")).json();
  await page.goto("/pipeline");
  await move(page, deal.name, "Won");
  await page.getByRole("link", { name: deal.name, exact: true }).click();
  await expect(page.getByText("Actual close", { exact: true }).locator("+ dd time")).toHaveAttribute("datetime", before.today);
  await nav(page, "Dashboard");
  await expect(page.getByRole("heading", { name: "Open funnel" })).toBeVisible();
  const after = await (await request.get("/api/dashboard")).json();
  expect(after.months.at(-1).count).toBe(before.months.at(-1).count + 1);
  expect(after.months.at(-1).value_cents).toBe(before.months.at(-1).value_cents + 98765);
  expect(after.funnel.New).toBe(before.funnel.New - 98765);
  await page.locator(".won summary").click();
  await expect(page.getByRole("table", { name: "Deals won" }).getByRole("row").last()).toContainText(String(after.months.at(-1).count));
  await nav(page, "Pipeline");
  await move(page, deal.name, "Lost");
  await move(page, deal.name, "New");
  await expect.poll(async () => (await (await request.get("/api/dashboard")).json()).funnel.New).toBe(before.funnel.New);
});

test("restart and seed reset use an isolated database", async ({ request }) => {
  const directory = mkdtempSync(join(tmpdir(), "accountable-restart-"));
  const database = join(directory, "restart.sqlite3");
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const address = socket.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate a test port.");
  const port = address.port;
  await new Promise<void>((done) => socket.close(() => done()));
  const origin = `http://127.0.0.1:${port}/api/`;
  const environment = { ...process.env, ACCOUNTABLE_DB: database };
  let server: ChildProcess | undefined;
  async function stop() {
    if (!server || server.exitCode !== null || server.signalCode !== null) return;
    const ended = once(server, "exit");
    if (process.platform === "win32" && server.pid) {
      // The Windows venv launcher starts a separate Python process that holds the database open.
      const terminate = spawn("taskkill.exe", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
      if ((await once(terminate, "exit"))[0] !== 0) server.kill();
    } else {
      server.kill();
    }
    await ended;
  }
  async function start() {
    server = spawn(python, ["-m", "uvicorn", "backend.main:app", "--port", String(port)], { env: environment, stdio: "ignore" });
    await expect.poll(async () => (await request.get(origin + "health").catch(() => undefined))?.ok(), { timeout: 10_000 }).toBe(true);
  }
  try {
    await start();
    expect((await request.put(origin + "profile", { data: { name: "Restart proof" } })).ok()).toBeTruthy();
    const initial = await (await request.get(origin + "pipeline")).json();
    const fresh = initial.deals.filter((deal: { stage: string }) => deal.stage === "New");
    const moved = await request.post(origin + `deals/${fresh[1].id}/move`, {
      data: { stage: "New", before_id: fresh[0].id },
    });
    expect(moved.ok()).toBeTruthy();
    await stop();
    await start();
    expect((await (await request.get(origin + "profile")).json()).name).toBe("Restart proof");
    const persisted = await (await request.get(origin + "pipeline")).json();
    const newOrder = persisted.deals.filter((deal: { stage: string }) => deal.stage === "New");
    expect(newOrder[0].id).toBe(fresh[1].id);
    await stop();
    const seed = spawn(python, ["-m", "backend.seed"], { env: environment, stdio: "ignore" });
    expect((await once(seed, "exit"))[0]).toBe(0);
    await start();
    expect((await (await request.get(origin + "profile")).json()).name).toBe("Morgan Lee");
  } finally {
    await stop();
    for (const file of [database, database + "-wal", database + "-shm", database + "-journal"]) rmSync(file, { force: true });
    rmdirSync(directory);
  }
});
