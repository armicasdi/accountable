import { useCallback, useEffect, useState } from "react";
import { api, ApiError, message } from "./api";
import {
  contactsFor,
  probabilities,
  singular,
  stages,
  statuses,
  type Activity,
  type Contact,
  type Deal,
  type Impact,
  type Kind,
  type Organization,
  type RecordData,
  type Stage,
  type Workspace,
} from "./model";
import { ErrorBanner, Field, Form, Modal } from "./ui";

type Props = { onClose: () => void; refresh: () => Promise<void> };
const text = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();

export function RecordForm({
  kind,
  record,
  stage,
  workspace,
  onClose,
  refresh,
}: Props & {
  kind: Kind;
  record?: RecordData;
  stage?: Stage;
  workspace: Workspace;
}) {
  const deal = record as Deal | undefined;
  const [organizationId, setOrganizationId] = useState(
    (record as Contact | undefined)?.organization_id ?? 0,
  );
  const [initialDeal] = useState(() => dealDefaults(deal, stage));
  const [mainContact, setMainContact] = useState(initialDeal.mainContact);
  const [dealStage, setDealStage] = useState(initialDeal.stage);
  const [probability, setProbability] = useState(initialDeal.probability);
  const title = `${record ? "Edit" : "Add"} ${singular[kind]}`;
  async function save(form: FormData) {
    const name = text(form, "name");
    const data =
      kind === "organizations"
        ? {
            name,
            website: text(form, "website"),
            industry: text(form, "industry"),
            notes: text(form, "notes"),
          }
        : kind === "contacts"
          ? {
              name,
              organization_id: organizationId,
              status: text(form, "status"),
              email: text(form, "email"),
              job_title: text(form, "job_title"),
              phone: text(form, "phone"),
            }
          : {
              name,
              organization_id: organizationId,
              main_contact_id: mainContact || null,
              stage: dealStage,
              expected_close: text(form, "expected_close"),
              value_cents: Math.round(Number(text(form, "value")) * 100),
              probability: probability === "" ? null : Number(probability),
              revision: initialDeal.revision,
            };
    await api(
      kind + (record ? `/${record.id}` : ""),
      record ? "PUT" : "POST",
      data,
    );
    await refresh();
  }
  return (
    <Modal title={title} onClose={onClose}>
      <Form
        onSave={save}
        onClose={onClose}
        action={record ? "Save changes" : title}
      >
        <Field label="Name">
          <input
            name="name"
            defaultValue={record?.name}
            required
            maxLength={240}
          />
        </Field>
        {kind !== "organizations" && (
          <Field label="Organization">
            <select
              value={organizationId || ""}
              required
              onChange={(event) => {
                const nextId = Number(event.target.value);
                setOrganizationId(nextId);
                if (
                  !contactsFor(workspace.contacts, nextId).some(
                    (item) => item.id === mainContact,
                  )
                )
                  setMainContact(0);
              }}
            >
              <option value="">Select an organization</option>
              {workspace.organizations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {kind === "organizations" && (
          <OrganizationFields
            organization={record as Organization | undefined}
          />
        )}
        {kind === "contacts" && (
          <ContactFields contact={record as Contact | undefined} />
        )}
        {kind === "deals" && (
          <DealFields
            deal={deal}
            stage={dealStage}
            probability={probability}
            mainContact={mainContact}
            contacts={contactsFor(workspace.contacts, organizationId)}
            setMainContact={setMainContact}
            setProbability={setProbability}
            changeStage={(next) => {
              setDealStage(next);
              setProbability(
                String(
                  next === deal?.stage ? deal.probability : probabilities[next],
                ),
              );
            }}
          />
        )}
      </Form>
    </Modal>
  );
}

function dealDefaults(deal?: Deal, stage?: Stage) {
  const initialStage = deal?.stage ?? stage ?? "New";
  return {
    stage: initialStage,
    mainContact: deal?.main_contact_id ?? 0,
    probability: String(deal?.probability ?? probabilities[initialStage]),
    revision: deal?.revision,
  };
}

function OrganizationFields({ organization }: { organization?: Organization }) {
  return (
    <>
      <Field label="Industry">
        <input name="industry" defaultValue={organization?.industry} />
      </Field>
      <Field label="Website">
        <input name="website" defaultValue={organization?.website} type="url" />
      </Field>
      <Field label="Notes">
        <textarea name="notes" defaultValue={organization?.notes} rows={3} />
      </Field>
    </>
  );
}

function ContactFields({ contact }: { contact?: Contact }) {
  return (
    <>
      <Field label="Status">
        <select name="status" defaultValue={contact?.status ?? "Lead"}>
          {statuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </Field>
      <Field label="Email">
        <input name="email" type="email" defaultValue={contact?.email} />
      </Field>
      <Field label="Phone">
        <input name="phone" type="tel" defaultValue={contact?.phone} />
      </Field>
      <Field label="Job title">
        <input name="job_title" defaultValue={contact?.job_title} />
      </Field>
    </>
  );
}

function DealFields({
  deal,
  stage,
  probability,
  mainContact,
  contacts,
  setMainContact,
  setProbability,
  changeStage,
}: {
  deal?: Deal;
  stage: Stage;
  probability: string;
  mainContact: number;
  contacts: Contact[];
  setMainContact: (id: number) => void;
  setProbability: (value: string) => void;
  changeStage: (stage: Stage) => void;
}) {
  return (
    <>
      <Field label="Main contact">
        <select
          value={mainContact}
          onChange={(event) => setMainContact(Number(event.target.value))}
        >
          <option value={0}>No main contact</option>
          {contacts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Stage">
        <select
          value={stage}
          onChange={(event) => changeStage(event.target.value as Stage)}
        >
          {stages.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </Field>
      <Field label="Value in US dollars">
        <input
          name="value"
          type="number"
          step=".01"
          min="0"
          max="9999999999.99"
          defaultValue={deal ? deal.value_cents / 100 : ""}
          required
        />
      </Field>
      <Field label="Probability (%)">
        <input
          type="number"
          min="0"
          max="100"
          step="1"
          value={probability}
          disabled={Boolean(deal && deal.stage !== stage)}
          onChange={(event) => setProbability(event.target.value)}
        />
      </Field>
      <Field label="Expected close date">
        <input
          name="expected_close"
          type="date"
          defaultValue={deal?.expected_close}
          required
        />
      </Field>
    </>
  );
}

const impactLabels: Record<string, string> = {
  organizations: "Organizations",
  contacts: "Contacts",
  deals: "Deals",
  activities: "Activities",
  stage_changes: "Stage changes",
};

type DeleteProps = Props & { path: string; name: string };

export function DeleteForm(props: DeleteProps) {
  return <DeleteConfirmation key={props.path} {...props} />;
}

function DeleteConfirmation({ path, name, onClose, refresh }: DeleteProps) {
  const [impact, setImpact] = useState<Impact>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);
  const loadImpact = useCallback(
    (signal?: AbortSignal) => {
      return api<Impact>(path + "/deletion-impact", "GET", undefined, signal)
        .then(
          (result) => {
            if (!signal?.aborted) setImpact(result);
          },
          (failure: unknown) => {
            if (!signal?.aborted) setError(message(failure));
          },
        )
        .finally(() => {
          if (!signal?.aborted) setPending(false);
        });
    },
    [path],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadImpact(controller.signal);
    return () => controller.abort();
  }, [loadImpact]);

  async function requestImpact() {
    setPending(true);
    setError("");
    setImpact(undefined);
    await loadImpact();
  }

  async function confirm() {
    if (!impact) return;
    setPending(true);
    setError("");
    try {
      await api(path, "DELETE", { token: impact.token });
      await refresh();
      onClose();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        await requestImpact();
        setError(message(failure));
      } else setError(message(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <Modal title={`Delete ${name}?`} onClose={onClose}>
      {impact ? (
        <div className="impact">
          <h3>Records to delete</h3>
          {Object.entries(impact.removed)
            .filter(([, values]) => values.length)
            .map(([key, values]) => (
              <div key={key}>
                <strong>{impactLabels[key]}</strong>
                <ul>
                  {values.map((row) => (
                    <li key={row.id}>{row.name}</li>
                  ))}
                </ul>
              </div>
            ))}
          {!!impact.cleared.length && (
            <>
              <h3>Main contact links to clear</h3>
              <ul>
                {impact.cleared.map((row) => (
                  <li key={row.id}>{row.name}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : pending ? (
        <p role="status">Checking linked records and history…</p>
      ) : null}
      {error && <ErrorBanner text={error} />}
      <div className="actions form-actions">
        <button className="quiet" onClick={onClose} disabled={pending}>
          Cancel
        </button>
        <button
          className={impact ? "danger" : "button"}
          disabled={pending}
          onClick={impact ? confirm : requestImpact}
        >
          {pending ? "Checking…" : impact ? "Delete" : "Retry impact check"}
        </button>
      </div>
    </Modal>
  );
}

export function ActivityForm({
  owner,
  activity,
  call,
  workspace,
  onClose,
  refresh,
}: Props & {
  owner?: string;
  activity?: Activity;
  call?: boolean;
  workspace: Workspace;
}) {
  const title = activity
    ? "Edit activity"
    : call
      ? "Log a call"
      : "Log activity";
  async function save(form: FormData) {
    const [kind, id] = (owner ?? text(form, "owner")).split("/");
    await api(
      activity ? `activities/${activity.id}` : "activities",
      activity ? "PUT" : "POST",
      {
        contact_id: kind === "contacts" ? Number(id) : null,
        deal_id: kind === "deals" ? Number(id) : null,
        type: call ? "Call" : text(form, "type"),
        description: text(form, "description"),
        occurred_at: text(form, "occurred_at") || null,
        follow_up: text(form, "follow_up") || null,
      },
    );
    await refresh();
  }
  return (
    <Modal title={title} onClose={onClose}>
      <Form
        onSave={save}
        onClose={onClose}
        action={
          call ? "Save call" : activity ? "Save changes" : "Save activity"
        }
      >
        {!owner && (
          <Field label="Contact or deal">
            <select name="owner" required>
              <option value="">Select a record</option>
              <optgroup label="Contacts">
                {workspace.contacts.map((row) => (
                  <option key={row.id} value={`contacts/${row.id}`}>
                    {row.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Deals">
                {workspace.deals.map((row) => (
                  <option key={row.id} value={`deals/${row.id}`}>
                    {row.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
        )}
        {!call && (
          <Field label="Type">
            <select name="type" defaultValue={activity?.type ?? "Note"}>
              <option>Note</option>
              <option>Call</option>
              <option>Email</option>
            </select>
          </Field>
        )}
        <Field label="Description">
          <textarea
            name="description"
            rows={3}
            defaultValue={activity?.description}
            required
          />
        </Field>
        <Field label="Occurred at">
          <input
            name="occurred_at"
            type="datetime-local"
            defaultValue={activity?.occurred_at.slice(0, 16)}
          />
        </Field>
        <Field label="Follow-up date">
          <input
            name="follow_up"
            type="date"
            defaultValue={activity?.follow_up ?? ""}
          />
        </Field>
      </Form>
    </Modal>
  );
}
