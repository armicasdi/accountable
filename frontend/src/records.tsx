import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  createTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Plus,
  Search,
} from "lucide-react";
import { api, message } from "./api";
import {
  dateLabel,
  money,
  singular,
  statuses,
  titles,
  type Activity,
  type Contact,
  type Deal,
  type Kind,
  type Organization,
  type RecordData,
  type Workspace,
} from "./model";
import { ActivityForm, DeleteForm, RecordForm } from "./record-forms";
import { DateText, ErrorBanner, Heading } from "./ui";

type Props = { kind: Kind; workspace: Workspace; refresh: () => Promise<void> };
const columnsByKind: Record<Kind, [string, string][]> = {
  organizations: [
    ["industry", "Industry"],
    ["website", "Website"],
  ],
  contacts: [
    ["organization", "Organization"],
    ["status", "Status"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["job_title", "Job title"],
  ],
  deals: [
    ["organization", "Organization"],
    ["stage", "Stage"],
    ["value_cents", "Value"],
    ["probability", "Probability"],
    ["expected_close", "Expected close"],
  ],
};

export function RecordList({ kind, workspace, refresh }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "name", desc: false },
  ]);
  const [editing, setEditing] = useState<RecordData | "new">();
  const [deleting, setDeleting] = useState<RecordData>();
  const records = workspace[kind];
  const data = useMemo(
    () =>
      kind === "contacts" && status
        ? records.filter((row) => (row as Contact).status === status)
        : records,
    [kind, records, status],
  );
  const organizationName = (id: number) =>
    workspace.organizations.find((item) => item.id === id)?.name ?? "";
  const columns: ColumnDef<RecordData>[] = [
    {
      accessorKey: "name",
      header: "Name",
      sortDescFirst: false,
      cell: ({ row }) => (
        <Link className="record-link" to={`/${kind}/${row.original.id}`}>
          {row.original.name}
        </Link>
      ),
    },
    ...columnsByKind[kind].map(([key, header]): ColumnDef<RecordData> => ({
      id: key,
      header,
      sortDescFirst: false,
      accessorFn: (row) =>
        key === "organization"
          ? organizationName((row as Contact).organization_id)
          : (row as unknown as Record<string, string | number>)[key],
      sortingFn: key === "expected_close" ? "basic" : "auto",
      cell: ({ getValue, row }) => {
        const value = getValue<string | number>();
        if (key === "value_cents")
          return <span className="number">{money(Number(value))}</span>;
        if (key === "probability")
          return <span className="number">{value}%</span>;
        if (key === "expected_close")
          return (
            <div className="date-line">
              <DateText value={String(value)} />
              {(row.original as Deal).late && (
                <span className="late">Late</span>
              )}
            </div>
          );
        if (key === "status" || key === "stage")
          return <span className="pill">{value}</span>;
        return value || "—";
      },
    })),
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      enableGlobalFilter: false,
      cell: ({ row }) => (
        <div className="row-actions">
          <button
            className="text-button"
            onClick={() => setEditing(row.original)}
            aria-label={`Edit ${row.original.name}`}
          >
            Edit
          </button>
          <button
            className="text-button remove"
            onClick={() => setDeleting(row.original)}
            aria-label={`Delete ${row.original.name}`}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];
  const table = createTable<RecordData>({
    onStateChange: () => {},
    renderFallbackValue: null,
    autoResetPageIndex: false,
    data,
    columns,
    state: {},
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: "includesString",
  });
  table.setOptions((options) => ({
    ...options,
    state: { ...table.initialState, sorting, globalFilter: query },
  }));
  return (
    <>
      <Heading title={titles[kind]}>
        <button className="button" onClick={() => setEditing("new")}>
          <Plus size={16} /> Add {singular[kind]}
        </button>
      </Heading>
      <div className="panel records-panel">
        <div className="table-controls">
          <label className="search">
            <Search size={16} />
            <input
              type="search"
              aria-label={`Search ${titles[kind].toLowerCase()}`}
              placeholder={`Search ${titles[kind].toLowerCase()}`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {kind === "contacts" && (
            <select
              aria-label="Contact status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {statuses.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          )}
        </div>
        <div className="table-scroll">
          <table className="record-table">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === "asc"
                            ? "ascending"
                            : sorted === "desc"
                              ? "descending"
                              : undefined
                        }
                      >
                        {header.column.getCanSort() ? (
                          <button
                            className="sort"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {sorted === "asc" ? (
                              <ArrowUp size={13} />
                            ) : sorted === "desc" ? (
                              <ArrowDown size={13} />
                            ) : (
                              <ArrowUpDown size={13} />
                            )}
                          </button>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.original.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!table.getRowModel().rows.length && (
          <p className="empty">No {kind} match this view.</p>
        )}
      </div>
      {editing && (
        <RecordForm
          kind={kind}
          workspace={workspace}
          onClose={() => setEditing(undefined)}
          record={editing === "new" ? undefined : editing}
          refresh={refresh}
        />
      )}
      {deleting && (
        <DeleteForm
          path={`${kind}/${deleting.id}`}
          name={deleting.name}
          onClose={() => setDeleting(undefined)}
          refresh={refresh}
        />
      )}
    </>
  );
}

function Related({
  heading,
  kind,
  records,
}: {
  heading: string;
  kind: Kind;
  records: RecordData[];
}) {
  return (
    <section className="panel">
      <h2>{heading}</h2>
      {records.length ? (
        <ul className="related">
          {records.map((item) => (
            <li key={item.id}>
              <Link to={`/${kind}/${item.id}`}>{item.name}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No linked {kind}.</p>
      )}
    </section>
  );
}

export function RecordDetail({ kind, workspace, refresh }: Props) {
  const { id } = useParams();
  const navigate = useNavigate();
  const recordId = Number(id);
  const row = workspace[kind].find((item) => item.id === recordId);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (!row)
    return (
      <>
        <Heading title="Record unavailable" />
        <Link to={`/${kind}`}>Back to {titles[kind].toLowerCase()}</Link>
      </>
    );
  return (
    <>
      <Link className="back" to={`/${kind}`}>
        ‹ {titles[kind]}
      </Link>
      <Heading title={row.name}>
        <button className="quiet" onClick={() => setEditing(true)}>
          Edit
        </button>
        <button className="quiet remove" onClick={() => setDeleting(true)}>
          Delete
        </button>
      </Heading>
      <div className="detail-grid">
        <RecordDetails kind={kind} row={row} workspace={workspace} />
        {kind === "organizations" ? (
          <div className="related-stack">
            <Related
              heading="Contacts"
              kind="contacts"
              records={workspace.contacts.filter(
                (item) => item.organization_id === recordId,
              )}
            />
            <Related
              heading="Deals"
              kind="deals"
              records={workspace.deals.filter(
                (item) => item.organization_id === recordId,
              )}
            />
          </div>
        ) : (
          <Timeline
            key={`${kind}/${id}`}
            kind={kind}
            recordId={recordId}
            workspace={workspace}
          />
        )}
      </div>
      {editing && (
        <RecordForm
          kind={kind}
          workspace={workspace}
          record={row}
          refresh={refresh}
          onClose={() => setEditing(false)}
        />
      )}
      {deleting && (
        <DeleteForm
          path={`${kind}/${recordId}`}
          name={row.name}
          onClose={() => setDeleting(false)}
          refresh={async () => {
            await refresh();
            navigate(`/${kind}`);
          }}
        />
      )}
    </>
  );
}

function RecordDetails({
  kind,
  row,
  workspace,
}: {
  kind: Kind;
  row: RecordData;
  workspace: Workspace;
}) {
  const organization = row as Organization;
  const contact = row as Contact;
  const deal = row as Deal;
  const org = workspace.organizations.find(
    (item) => item.id === contact.organization_id,
  );
  const mainContact = workspace.contacts.find(
    (item) => item.id === deal.main_contact_id,
  );
  return (
    <section className="panel">
      <h2>
        {singular[kind][0].toUpperCase() + singular[kind].slice(1)} details
      </h2>
      <dl className="details">
        {kind === "organizations" && (
          <>
            <dt>Industry</dt>
            <dd>{organization.industry || "—"}</dd>
            <dt>Website</dt>
            <dd>
              {/^https?:\/\//i.test(organization.website) ? (
                <a href={organization.website} target="_blank" rel="noreferrer">
                  {organization.website}
                </a>
              ) : (
                organization.website || "—"
              )}
            </dd>
            <dt>Notes</dt>
            <dd>{organization.notes || "—"}</dd>
          </>
        )}
        {org && (
          <>
            <dt>Organization</dt>
            <dd>
              <Link to={`/organizations/${org.id}`}>{org.name}</Link>
            </dd>
          </>
        )}
        {kind === "contacts" && (
          <>
            <dt>Status</dt>
            <dd>{contact.status}</dd>
            <dt>Email</dt>
            <dd>{contact.email || "—"}</dd>
            <dt>Phone</dt>
            <dd>{contact.phone || "—"}</dd>
            <dt>Job title</dt>
            <dd>{contact.job_title || "—"}</dd>
          </>
        )}
        {kind === "deals" && (
          <>
            <dt>Main contact</dt>
            <dd>
              {mainContact ? (
                <Link to={`/contacts/${mainContact.id}`}>
                  {mainContact.name}
                </Link>
              ) : (
                "No main contact"
              )}
            </dd>
            <dt>Stage</dt>
            <dd>{deal.stage}</dd>
            <dt>Value</dt>
            <dd className="number">{money(deal.value_cents)}</dd>
            <dt>Probability</dt>
            <dd className="number">{deal.probability}%</dd>
            <dt>Expected close</dt>
            <dd className="date-line">
              <DateText value={deal.expected_close} />
              {deal.late && <span className="late">Late</span>}
            </dd>
            <dt>Actual close</dt>
            <dd>
              {deal.actual_close ? <DateText value={deal.actual_close} /> : "—"}
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}

function Timeline({
  kind,
  recordId,
  workspace,
}: {
  kind: "contacts" | "deals";
  recordId: number;
  workspace: Workspace;
}) {
  const [entries, setEntries] = useState<Activity[]>();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Activity | "new">();
  const [deleting, setDeleting] = useState<Activity>();
  const [completing, setCompleting] = useState<number>();
  const owner = `${kind}/${recordId}`;
  const load = useCallback(
    (signal?: AbortSignal) => {
      return api<Activity[]>(
        owner + "/timeline",
        "GET",
        undefined,
        signal,
      ).then(
        (result) => {
          if (signal?.aborted) return;
          setEntries(result);
          setError("");
        },
        (failure: unknown) => {
          if (!signal?.aborted) setError(message(failure));
        },
      );
    },
    [owner],
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, workspace]);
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
    <section className="panel">
      <div className="panel-head">
        <h2>Timeline</h2>
        <button className="button" onClick={() => setEditing("new")}>
          <Plus size={15} /> Log activity
        </button>
      </div>
      {error && <ErrorBanner text={error} retry={() => load()} />}
      {!entries && !error && <p role="status">Loading timeline…</p>}
      {entries?.length === 0 && <p className="empty">No activity yet.</p>}
      {entries?.map((entry) => (
        <article className="timeline-entry" key={`${entry.source}-${entry.id}`}>
          <div className="panel-head">
            <strong>{entry.type}</strong>
            <DateText value={entry.occurred_at} />
          </div>
          <p>{entry.description}</p>
          {entry.follow_up && (
            <div className="entry-task">
              <span>
                Follow up {dateLabel(entry.follow_up)}{" "}
                {entry.done ? "· Done" : ""}
              </span>
              {!entry.done && (
                <button
                  className="text-button"
                  disabled={completing === entry.id}
                  onClick={() => complete(entry.id)}
                >
                  <Check size={14} /> Mark done
                </button>
              )}
            </div>
          )}
          {entry.source === "activity" && (
            <div className="row-actions">
              <button
                className="text-button"
                onClick={() => setEditing(entry)}
                aria-label={`Edit ${entry.description}`}
              >
                Edit
              </button>
              <button
                className="text-button remove"
                onClick={() => setDeleting(entry)}
                aria-label={`Delete ${entry.description}`}
              >
                Delete
              </button>
            </div>
          )}
        </article>
      ))}
      {editing && (
        <ActivityForm
          workspace={workspace}
          owner={owner}
          activity={editing === "new" ? undefined : editing}
          refresh={load}
          onClose={() => setEditing(undefined)}
        />
      )}
      {deleting && (
        <DeleteForm
          path={`activities/${deleting.id}`}
          name={deleting.description}
          refresh={load}
          onClose={() => setDeleting(undefined)}
        />
      )}
    </section>
  );
}
