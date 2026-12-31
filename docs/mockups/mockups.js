const stages = [
  { name: "New", chance: 10, color: "#06d6a0", tint: "#ddf7ee" },
  { name: "Qualified", chance: 25, color: "#ffc145", tint: "#fff3d7" },
  { name: "Proposal", chance: 50, color: "#f78c6b", tint: "#fceae4" },
  { name: "Negotiation", chance: 75, color: "#118ab2", tint: "#dceff5" },
  { name: "Won", chance: 100, color: "#ef476f", tint: "#fae7ee" },
  { name: "Lost", chance: 0, color: "#78929c", tint: "#e7edef" },
];

const deals = [
  { id: 1, name: "Retail rollout", org: "Northline Studio", value: 18500, stage: 0, date: "2026-07-14" },
  { id: 2, name: "Warehouse review", org: "Juniper Supply", value: 9200, stage: 0, date: "2026-07-20" },
  { id: 3, name: "Site onboarding", org: "Brightforge Energy", value: 24000, stage: 1, date: "2026-07-10" },
  { id: 4, name: "Service renewal", org: "Morrow Health", value: 12000, stage: 1, date: "2026-07-08" },
  { id: 5, name: "Field team pilot", org: "Atlas Fieldworks", value: 34000, stage: 2, date: "2026-06-22" },
  { id: 6, name: "West coast launch", org: "Common Ground Coffee", value: 26500, stage: 2, date: "2026-07-03" },
  { id: 7, name: "Annual agreement", org: "Harbor & Pine", value: 48000, stage: 3, date: "2026-06-30" },
  { id: 8, name: "Support package", org: "Evergreen Print", value: 16000, stage: 3, date: "2026-07-02" },
  { id: 9, name: "Regional expansion", org: "Cedar House", value: 38200, stage: 4, date: "2026-06-18" },
  { id: 10, name: "Q3 supply order", org: "Juniper Supply", value: 24000, stage: 4, date: "2026-06-09" },
  { id: 11, name: "Fleet upgrade", org: "Mercer Logistics", value: 17000, stage: 5, date: "2026-06-17" },
];

const followups = [
  { id: 1, action: "Call Nina about the pilot", record: "Atlas Fieldworks", date: "2026-06-23" },
  { id: 2, action: "Send the renewal estimate", record: "Morrow Health", date: "2026-06-25" },
  { id: 3, action: "Confirm the start date", record: "Cedar House", date: "2026-06-26" },
  { id: 4, action: "Review the agreement with Alex", record: "Harbor & Pine", date: "2026-06-29" },
];

const activity = [
  { icon: "↗", action: "Moved to Negotiation", record: "Annual agreement", date: "2026-06-25" },
  { icon: "☎", action: "Logged a call", record: "Nina Reyes", date: "2026-06-24" },
  { icon: "✓", action: "Marked Won", record: "Regional expansion", date: "2026-06-18" },
];

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const wonRevenue = [22000, 38000, 31000, 52000, 46000, 62200];
const wonCounts = [1, 2, 1, 3, 2, 2];
const today = "2026-06-26";
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const app = document.querySelector("#app");
let profile = "Morgan Lee";
let draggedId;

function usd(value) {
  return "US" + money.format(value);
}

function dateLabel(date) {
  return dateFormat.format(new Date(date + "T00:00:00Z"));
}

function dateTag(date, className = "") {
  return `<time class="${className}" datetime="${date}">${dateLabel(date)}</time>`;
}

function escapeHtml(text) {
  const element = document.createElement("span");
  element.textContent = text;
  return element.innerHTML.replaceAll('"', "&quot;");
}

function totals(records) {
  return records.reduce((sum, deal) => ({
    value: sum.value + deal.value,
    expected: sum.expected + deal.value * stages[deal.stage].chance / 100,
  }), { value: 0, expected: 0 });
}

function chart(kind, title, values) {
  const display = kind === "line" ? usd : (value) => value;
  return `<figure class="panel ${kind === "line" ? "revenue" : "won"}">
    <div class="panel-head"><h2>${title}</h2><small>Jan–Jun 2026</small></div>
    <div class="plot"><canvas data-chart="${kind}" aria-hidden="true"></canvas></div>
    <details class="chart-data"><summary>View monthly values</summary>
      <table aria-label="${title}"><thead><tr><th>Month</th><th>${title}</th></tr></thead><tbody>
      ${months.map((month, index) => `<tr><th scope="row">${month}</th><td>${display(values[index])}</td></tr>`).join("")}
      </tbody></table>
    </details>
  </figure>`;
}

function funnel() {
  const values = stages.slice(0, 4).map((_, index) => totals(deals.filter((deal) => deal.stage === index)).value);
  const largest = Math.max(1, ...values);
  return `<div class="funnel-list">${values.map((value, index) => `
    <div class="funnel-row" style="--stage:${stages[index].color};--share:${value / largest * 100}%">
      <span class="funnel-label">${stages[index].name}</span>
      <span class="funnel-meter" aria-hidden="true"><span></span></span>
      <strong class="number funnel-amount">${usd(value)}</strong>
    </div>`).join("")}</div>`;
}

function tasks() {
  const groups = [
    { title: "Overdue", rows: followups.filter((task) => task.date < today) },
    { title: "Upcoming", rows: followups.filter((task) => task.date >= today) },
  ];
  return `<div class="panel-head"><h2>Follow-ups</h2><small>${followups.length} pending</small></div>`
    + groups.filter((group) => group.rows.length).map((group) => `
      <h3 class="task-group ${group.title.toLowerCase()}">${group.title}</h3>
      ${group.rows.map((task) => `<div class="task-row">
        <button class="check" type="button" data-complete="${task.id}" aria-label="Mark ${escapeHtml(task.action)} done">✓</button>
        <div><a href="#record" data-task="${task.id}">${escapeHtml(task.action)}</a><small>${escapeHtml(task.record)}</small></div>
        ${dateTag(task.date, task.date < today ? "past" : "")}
      </div>`).join("")}`).join("")
    + (followups.length ? "" : '<p class="muted">No pending follow-ups.</p>');
}

function recentActivity() {
  return `<div class="panel-head"><h2>Recent activity</h2></div>${activity.slice(0, 3).map((entry, index) => `
    <div class="feed-row"><span class="feed-icon" aria-hidden="true">${entry.icon}</span>
      <div><a href="#record" data-activity="${index}">${escapeHtml(entry.action)}</a><small>${escapeHtml(entry.record)}</small></div>
      ${dateTag(entry.date)}
    </div>`).join("")}`;
}

function dealCard(deal) {
  const late = deal.stage < 4 && deal.date < today;
  return `<article class="deal" draggable="true" data-deal="${deal.id}">
    <div class="deal-top"><a class="deal-link" href="#record" data-open="${deal.id}">${escapeHtml(deal.name)}</a>
    <button class="icon-button" type="button" data-move="${deal.id}" aria-label="Move ${escapeHtml(deal.name)}">⋯</button></div>
    <small class="deal-org">${escapeHtml(deal.org)}</small>
    <strong class="number deal-value">${usd(deal.value)}</strong>
    <div class="deal-date">${dateTag(deal.date)}${late ? '<span class="late">Late</span>' : ""}</div>
  </article>`;
}

function columns() {
  return stages.map((stage, index) => {
    const records = deals.filter((deal) => deal.stage === index);
    const sum = totals(records);
    return `<section class="stage ${index >= 4 ? "closed" : ""}" data-stage="${index}" aria-label="${stage.name}" style="--stage:${stage.color};--stage-tint:${stage.tint}">
      <header class="stage-header">
        <div class="stage-title"><span class="stage-dot" aria-hidden="true"></span><h3>${stage.name}</h3><span class="number stage-count" aria-label="${records.length} deals">${records.length}</span></div>
        <dl class="stage-stats"><div><dt>Value</dt><dd class="number">${usd(sum.value)}</dd></div><div><dt>Expected</dt><dd class="number">${usd(sum.expected)}</dd></div></dl>
      </header>
      <div class="card-list">${records.map(dealCard).join("")}</div>
      <button class="add-in-stage" type="button" data-add="${index}" aria-label="Add deal to ${stage.name}">+ Add deal</button>
    </section>`;
  }).join("");
}

app.innerHTML = `<div class="shell">
  <aside class="rail">
    <a class="brand" href="#dashboard"><span class="mark" aria-hidden="true"><i></i></span>Accountable</a>
    <nav aria-label="Main navigation">
      <a class="nav-item" href="#dashboard" aria-current="location"><span class="nav-icon" aria-hidden="true">⊞</span>Dashboard</a>
      <span class="nav-item"><span class="nav-icon" aria-hidden="true">▤</span>Organizations</span>
      <span class="nav-item"><span class="nav-icon" aria-hidden="true">◎</span>Contacts</span>
      <span class="nav-item"><span class="nav-icon" aria-hidden="true">◇</span>Deals</span>
      <a class="nav-item" href="#pipeline"><span class="nav-icon" aria-hidden="true">▥</span>Pipeline</a>
    </nav>
    <button class="profile" type="button" data-profile><span class="avatar" aria-hidden="true">ML</span><span><strong id="profile-name">Morgan Lee</strong><small class="muted">Local profile</small></span></button>
  </aside>
  <main>
    <section class="screen" id="dashboard" aria-labelledby="dashboard-title">
      <header class="heading"><div><h1 id="dashboard-title">Dashboard</h1><p>Friday, June 26, 2026</p></div>
        <div class="actions"><a class="quiet" href="#pipeline">View pipeline</a><button type="button" class="button" data-log>Log a call</button></div>
      </header>
      <div class="dash-grid">
        <div class="panel metrics" id="metrics"></div>
        <section class="panel followups" id="tasks" aria-label="Follow-ups"></section>
        ${chart("line", "Won revenue", wonRevenue)}
        ${chart("bars", "Deals won", wonCounts)}
        <section class="panel funnel"><div class="panel-head"><h2>Open funnel</h2><small>Deal value</small></div><div id="funnel"></div></section>
        <section class="panel activity" id="activity" aria-label="Recent activity"></section>
      </div>
    </section>
    <section class="screen" id="pipeline" aria-labelledby="pipeline-title">
      <header class="heading"><div><h2 class="page-title" id="pipeline-title">Pipeline</h2></div><div class="actions"><button type="button" class="button" data-add="0">+ Add deal</button></div></header>
      <div class="board-summary" id="board-summary" aria-live="polite"></div>
      <div class="board-scroll" tabindex="0" role="region" aria-label="Pipeline board"><div class="board" id="board"></div></div>
    </section>
  </main>
  <dialog id="record" aria-labelledby="dialog-title"></dialog>
</div>`;

const dialog = document.querySelector("#record");
const board = document.querySelector("#board");

function renderDeals() {
  const open = deals.filter((deal) => deal.stage < 4);
  const sum = totals(open);
  document.querySelector("#metrics").innerHTML = `<div class="metric"><span>Open pipeline value</span><strong class="number">${usd(sum.value)}</strong></div>
    <div class="metric"><span>Expected revenue</span><strong class="number">${usd(sum.expected)}</strong></div>`;
  document.querySelector("#board-summary").innerHTML = `<span>${open.length} open deals</span><span>Open value <strong class="number">${usd(sum.value)}</strong></span>
    <span>Expected revenue <strong class="number">${usd(sum.expected)}</strong></span>`;
  document.querySelector("#funnel").innerHTML = funnel();
  board.innerHTML = columns();
}

function refreshWork() {
  document.querySelector("#tasks").innerHTML = tasks();
  document.querySelector("#activity").innerHTML = recentActivity();
}

function drawChart(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  const line = canvas.dataset.chart === "line";
  const values = line ? wonRevenue : wonCounts;
  const ticks = line ? [0, 20000, 40000, 60000] : [0, 1, 2, 3];
  const max = line ? 68000 : 3.25;
  const left = line ? 51 : 18;
  const right = width - 8;
  const bottom = height - 23;
  const top = 6;
  const x = (index) => left + (right - left) * (index + 0.5) / values.length;
  const y = (value) => bottom - (bottom - top) * value / max;
  context.font = '10px "JetBrains Mono", monospace';
  context.fillStyle = "#45636c";
  context.textAlign = "right";
  ticks.forEach((value) => {
    const row = y(value);
    context.strokeStyle = "#e3ebed";
    context.beginPath();
    context.moveTo(left, row);
    context.lineTo(right, row);
    context.stroke();
    context.fillText(line ? `US$${value / 1000}k` : value, left - 5, row + 3);
  });
  context.textAlign = "center";
  months.forEach((month, index) => context.fillText(month, x(index), height - 5));

  if (!line) {
    const barWidth = Math.min(31, (right - left) / 10);
    values.forEach((value, index) => {
      context.fillStyle = index === 5 ? "#e5a528" : "#ffc145";
      context.beginPath();
      context.roundRect(x(index) - barWidth / 2, y(value), barWidth, bottom - y(value), [4, 4, 0, 0]);
      context.fill();
    });
    return;
  }
  context.beginPath();
  context.moveTo(x(0), bottom);
  values.forEach((value, index) => context.lineTo(x(index), y(value)));
  context.lineTo(x(values.length - 1), bottom);
  context.closePath();
  context.fillStyle = "#e0f9f0";
  context.fill();
  context.beginPath();
  values.forEach((value, index) => {
    if (index === 0) context.moveTo(x(index), y(value));
    else context.lineTo(x(index), y(value));
  });
  context.strokeStyle = "#00876a";
  context.lineWidth = 2.5;
  context.stroke();
  values.forEach((value, index) => {
    context.beginPath();
    context.arc(x(index), y(value), 3.5, 0, Math.PI * 2);
    context.fillStyle = "#00876a";
    context.fill();
  });
}

function showForm(title, fields, action, handleSave) {
  dialog.innerHTML = `<h2 id="dialog-title">${title}</h2><form>
    ${fields}<div class="actions"><button type="button" class="quiet" data-close>Cancel</button><button type="submit" class="button">${action}</button></div></form>`;
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    handleSave(new FormData(event.currentTarget));
    dialog.close();
  });
  dialog.showModal();
}

function showRecord(title, detail) {
  dialog.innerHTML = `<h2 id="dialog-title">${escapeHtml(title)}</h2><p>${escapeHtml(detail)}</p>
    <form method="dialog"><div class="actions"><button class="quiet">Close</button></div></form>`;
  dialog.showModal();
}

function stageOptions(selected) {
  return stages.map((stage, index) => `<option value="${index}" ${index === selected ? "selected" : ""}>${stage.name}</option>`).join("");
}

function moveDeal(deal, stage, beforeId) {
  const previous = deal.stage;
  deals.splice(deals.indexOf(deal), 1);
  deal.stage = stage;
  const before = deals.findIndex((other) => other.id === beforeId);
  deals.splice(before === -1 ? deals.length : before, 0, deal);
  if (stage !== previous) {
    activity.unshift({ icon: "↗", action: `Moved from ${stages[previous].name} to ${stages[stage].name}`, record: deal.name, date: today });
  }
  renderDeals();
  refreshWork();
  board.querySelector(`[data-move="${deal.id}"]`).focus({ preventScroll: true });
}

function addDeal(selected) {
  showForm("Add deal", `<label>Deal name<input name="name" required></label>
    <label>Organization<input name="org" required></label>
    <label>Value in US dollars<input name="value" type="number" step=".01" min="0" required></label>
    <label>Expected close date<input name="date" type="date" required></label>
    <label>Stage<select name="stage">${stageOptions(selected)}</select></label>`, "Add deal", (data) => {
    deals.push({ id: Math.max(...deals.map((deal) => deal.id)) + 1, name: data.get("name"), org: data.get("org"), value: Number(data.get("value")), date: data.get("date"), stage: Number(data.get("stage")) });
    renderDeals();
  });
}

function editPosition(deal) {
  const positionOptions = (stage) => '<option value="">End of column</option>' + deals
    .filter((other) => other.stage === stage && other !== deal)
    .map((other) => `<option value="${other.id}">Before ${escapeHtml(other.name)}</option>`).join("");
  showForm(`Move ${escapeHtml(deal.name)}`, `<label>Stage<select name="stage">${stageOptions(deal.stage)}</select></label>
    <label>Position<select name="before">${positionOptions(deal.stage)}</select></label>`, "Move deal", (data) => {
    moveDeal(deal, Number(data.get("stage")), Number(data.get("before")));
  });
  dialog.querySelector('[name="stage"]').addEventListener("change", (event) => {
    dialog.querySelector('[name="before"]').innerHTML = positionOptions(Number(event.target.value));
  });
}

function logCall() {
  showForm("Log a call", `<label>Contact or deal<input name="record" required></label>
    <label>Description<textarea name="notes" rows="3" required></textarea></label>
    <label>Follow-up date<input name="followup" type="date"></label>`, "Save call", (data) => {
    const record = data.get("record");
    activity.unshift({ icon: "☎", action: "Logged a call", record, detail: data.get("notes"), date: today });
    if (data.get("followup")) {
      followups.push({ id: Date.now(), action: "Follow up on the call", record, date: data.get("followup") });
      followups.sort((first, second) => first.date.localeCompare(second.date));
    }
    refreshWork();
  });
}

app.addEventListener("click", (event) => {
  const control = event.target.closest("button, a");
  if (!control) return;
  const { add, complete, move, open, task, activity: entry, close, log, profile: profileAction } = control.dataset;
  if (close !== undefined) dialog.close();
  if (add !== undefined) addDeal(Number(add));
  if (move) editPosition(deals.find((deal) => deal.id === Number(move)));
  if (log !== undefined) logCall();
  if (complete) {
    followups.splice(followups.findIndex((item) => item.id === Number(complete)), 1);
    refreshWork();
    (document.querySelector("[data-complete]") || document.querySelector("[data-log]")).focus();
  }
  if (open || task || entry !== undefined) {
    event.preventDefault();
    if (open) {
      const deal = deals.find((item) => item.id === Number(open));
      showRecord(deal.name, `${deal.org} · ${stages[deal.stage].name} · ${usd(deal.value)} · Expected close ${dateLabel(deal.date)}`);
    } else if (task) {
      const item = followups.find((row) => row.id === Number(task));
      showRecord(item.action, `${item.record} · Due ${dateLabel(item.date)}`);
    } else {
      const item = activity[Number(entry)];
      showRecord(item.action, item.detail || item.record);
    }
  }
  if (profileAction !== undefined) {
    showForm("Local profile", `<label>Display name<input name="name" value="${escapeHtml(profile)}" required></label>`, "Save profile", (data) => {
      profile = data.get("name");
      document.querySelector("#profile-name").textContent = profile;
      document.querySelector(".avatar").textContent = profile.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
    });
  }
});

board.addEventListener("dragstart", (event) => {
  const card = event.target.closest(".deal");
  if (!card) return;
  draggedId = Number(card.dataset.deal);
  event.dataTransfer.setData("text/plain", String(draggedId));
  event.dataTransfer.effectAllowed = "move";
});

board.addEventListener("dragover", (event) => {
  if (!draggedId) return;
  const stage = event.target.closest(".stage");
  if (!stage) return;
  event.preventDefault();
  board.querySelector(".target")?.classList.remove("target");
  stage.classList.add("target");
});

board.addEventListener("dragend", () => {
  draggedId = undefined;
  board.querySelector(".target")?.classList.remove("target");
});

board.addEventListener("drop", (event) => {
  const stage = event.target.closest(".stage");
  if (!stage || !draggedId) return;
  event.preventDefault();
  const deal = deals.find((item) => item.id === draggedId);
  const before = [...stage.querySelectorAll(".deal")].find((card) => {
    const bounds = card.getBoundingClientRect();
    return Number(card.dataset.deal) !== draggedId && event.clientY < bounds.top + bounds.height / 2;
  });
  draggedId = undefined;
  moveDeal(deal, Number(stage.dataset.stage), Number(before?.dataset.deal));
});

function updateNavigation() {
  const section = location.hash === "#pipeline" ? "#pipeline" : "#dashboard";
  document.querySelectorAll(".rail nav a").forEach((link) => {
    if (link.hash === section) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

renderDeals();
refreshWork();
updateNavigation();
window.addEventListener("hashchange", updateNavigation);
const plots = document.querySelectorAll("canvas[data-chart]");
const chartObserver = new ResizeObserver((entries) => entries.forEach(({ target }) => drawChart(target)));
plots.forEach((plot) => chartObserver.observe(plot));
document.fonts.ready.then(() => plots.forEach(drawChart));
