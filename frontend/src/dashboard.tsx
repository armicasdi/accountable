import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Mail, NotebookPen, Phone } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, message } from "./api";
import {
  fullDate,
  money,
  monthLabel,
  stages,
  type DashboardData,
  type FeedItem,
  type Month,
  type Workspace,
} from "./model";
import { ActivityForm } from "./record-forms";
import { DateText, ErrorBanner, Heading } from "./ui";

export function dashboardGroups(rows: FeedItem[], today: string) {
  const pending = rows
    .filter((row) => row.follow_up && !row.done)
    .sort((first, second) => first.follow_up!.localeCompare(second.follow_up!));
  return [
    { title: "Overdue", rows: pending.filter((row) => row.follow_up! < today) },
    {
      title: "Upcoming",
      rows: pending.filter((row) => row.follow_up! >= today),
    },
  ];
}

export function Dashboard({ workspace }: { workspace: Workspace }) {
  const [data, setData] = useState<DashboardData>();
  const [error, setError] = useState("");
  const [logging, setLogging] = useState(false);
  const [completing, setCompleting] = useState<number>();
  function load(signal?: AbortSignal) {
    return api<DashboardData>("dashboard", "GET", undefined, signal).then(
      (result) => {
        if (signal?.aborted) return;
        setData(result);
        setError("");
      },
      (failure: unknown) => {
        if (!signal?.aborted) setError(message(failure));
      },
    );
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, []);
  async function complete(id: number) {
    setCompleting(id);
    try {
      await api(`activities/${id}/complete`, "POST");
      await load();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setCompleting(undefined);
    }
  }
  return (
    <>
      <Heading
        title="Dashboard"
        detail={fullDate(data?.today ?? workspace.today)}
      >
        <Link to="/pipeline" className="quiet">
          View pipeline
        </Link>
        <button className="button" onClick={() => setLogging(true)}>
          Log a call
        </button>
      </Heading>
      {error && <ErrorBanner text={error} retry={() => load()} />}
      {!data && !error && <p role="status">Loading dashboard…</p>}
      {data && (
        <div className="dashboard-grid">
          <section className="metrics" aria-label="Sales metrics">
            <div>
              <span>Open pipeline value</span>
              <strong className="number">{money(data.open.value_cents)}</strong>
            </div>
            <div>
              <span>Expected revenue</span>
              <strong className="number">
                {money(data.open.weighted_cents)}
              </strong>
            </div>
          </section>
          <section className="panel recent">
            <div className="panel-head">
              <h2>Recent activity</h2>
            </div>
            {data.recent.length === 0 && (
              <p className="empty">No recent activity.</p>
            )}
            {data.recent.length > 0 && (
              <div
                className="recent-entries"
                role="group"
                aria-label="Recent activity entries"
              >
                {data.recent.map((item) => {
                  const Icon =
                    item.source === "stage"
                      ? ArrowUpRight
                      : item.type === "Call"
                        ? Phone
                        : item.type === "Email"
                          ? Mail
                          : NotebookPen;
                  return (
                    <div className="feed-row" key={`${item.source}-${item.id}`}>
                      <span className="feed-icon">
                        <Icon size={14} />
                      </span>
                      <div>
                        <Link to={`/${item.owner_kind}/${item.owner_id}`}>
                          {item.source === "stage"
                            ? item.description
                            : item.type === "Email"
                              ? "Logged an email"
                              : `Logged a ${item.type.toLowerCase()}`}
                        </Link>
                        <small>{item.owner_name}</small>
                      </div>
                      <DateText value={item.occurred_at} />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          <section className="panel followups">
            <div className="panel-head">
              <h2>Follow-ups</h2>
              <span className="pill">{data.followups.length} pending</span>
            </div>
            {data.followups.length === 0 && (
              <p className="empty">No pending follow-ups.</p>
            )}
            {dashboardGroups(data.followups, data.today)
              .filter((group) => group.rows.length)
              .map((group) => (
                <div key={group.title}>
                  <h3 className={group.title === "Overdue" ? "overdue" : ""}>
                    {group.title}
                  </h3>
                  {group.rows.map((item) => (
                    <div className="task-row" key={item.id}>
                      <button
                        type="button"
                        className="task-check"
                        disabled={completing !== undefined}
                        onClick={() => complete(item.id)}
                        aria-label={`Mark ${item.description} done`}
                      >
                        <Check size={14} />
                      </button>
                      <div>
                        <Link to={`/${item.owner_kind}/${item.owner_id}`}>
                          {item.description}
                        </Link>
                        <small>{item.owner_name}</small>
                      </div>
                      {item.follow_up && (
                        <span className={item.overdue ? "overdue" : ""}>
                          <DateText value={item.follow_up} />
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
          </section>
          <MonthlyChart kind="revenue" months={data.months} />
          <MonthlyChart kind="won" months={data.months} />
          <section className="panel funnel">
            <div className="panel-head">
              <h2>Open funnel</h2>
              <small>Deal value</small>
            </div>
            {stages.slice(0, 4).map((stage) => {
              const value = data.funnel[stage] ?? 0;
              const maximum = Math.max(
                1,
                ...Object.values(data.funnel).map((amount) => amount ?? 0),
              );
              return (
                <div className="funnel-row" key={stage}>
                  <span>{stage}</span>
                  <span className="funnel-track" aria-hidden="true">
                    <i
                      style={{
                        width: `${(value / maximum) * 100}%`,
                        background: `var(--stage-${stage.toLowerCase()})`,
                      }}
                    />
                  </span>
                  <strong className="number">{money(value)}</strong>
                </div>
              );
            })}
          </section>
        </div>
      )}
      {logging && (
        <ActivityForm
          workspace={workspace}
          call
          onClose={() => setLogging(false)}
          refresh={load}
        />
      )}
    </>
  );
}

export function MonthlyValues({
  months,
  revenue,
}: {
  months: Month[];
  revenue: boolean;
}) {
  const title = revenue ? "Won revenue" : "Deals won";
  return (
    <details className="chart-data">
      <summary>View monthly values</summary>
      <table aria-label={title}>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">{title}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month}>
              <th scope="row">{monthLabel(month.month)}</th>
              <td className="number">
                {revenue ? money(month.value_cents) : month.count}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function MonthlyChart({
  kind,
  months,
}: {
  kind: "revenue" | "won";
  months: Month[];
}) {
  const revenue = kind === "revenue";
  const title = revenue ? "Won revenue" : "Deals won";
  const chartData = months.map((month) => ({
    ...month,
    label: monthLabel(month.month),
  }));
  const start = months[0]?.month;
  const end = months.at(-1)?.month;
  const ticks = { fontSize: 10, fill: "var(--chart-label)" };
  const grid = <CartesianGrid vertical={false} stroke="var(--chart-grid)" />;
  const tooltipStyle = {
    backgroundColor: "var(--surface)",
    borderColor: "var(--chart-tooltip-edge)",
  };
  const x = (
    <XAxis
      dataKey="label"
      axisLine={false}
      tickLine={false}
      tick={ticks}
      interval={0}
      padding={revenue ? { left: 18, right: 18 } : undefined}
    />
  );
  return (
    <figure className={`panel monthly ${kind}`}>
      <div className="panel-head">
        <h2>{title}</h2>
        {start && end && (
          <small>
            {monthLabel(start)}–{monthLabel(end)} {end.slice(0, 4)}
          </small>
        )}
      </div>
      <div className="chart" aria-hidden="true">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 280, height: 125 }}
        >
          {revenue ? (
            <AreaChart data={chartData}>
              {grid}
              {x}
              <YAxis
                width={53}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={ticks}
                tickCount={4}
                interval={0}
                tickFormatter={(value: number) =>
                  value >= 100000 ? `US$${value / 100000}k` : money(value)
                }
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ stroke: "var(--chart-cursor)" }}
                formatter={(value) => [money(Number(value)), title]}
              />
              <Area
                dataKey="value_cents"
                stroke="var(--chart-revenue-line)"
                strokeWidth={2.5}
                fill="var(--chart-revenue-area)"
                dot={{ r: 3, fill: "var(--chart-revenue-line)" }}
                isAnimationActive={false}
              />
            </AreaChart>
          ) : (
            <BarChart data={chartData}>
              {grid}
              {x}
              <YAxis
                width={22}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={ticks}
                tickCount={4}
                domain={[0, (max: number) => Math.max(3, max)]}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "var(--chart-cursor)" }}
                formatter={(value) => [Number(value), title]}
              />
              <Bar
                dataKey="count"
                fill="var(--chart-won-bar)"
                maxBarSize={28}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              >
                {chartData.map(({ month }) => (
                  <Cell
                    key={month}
                    fill={
                      month === end
                        ? "var(--chart-won-latest)"
                        : "var(--chart-won-bar)"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <MonthlyValues months={months} revenue={revenue} />
    </figure>
  );
}
