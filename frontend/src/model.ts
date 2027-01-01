export const stages = [
  "New",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Won",
  "Lost",
] as const;
export const statuses = ["Lead", "Qualified", "Customer"] as const;
export const colors = [
  "#06d6a0",
  "#ffc145",
  "#f78c6b",
  "#118ab2",
  "#ef476f",
  "#78929c",
];
export const probabilities = {
  New: 10,
  Qualified: 25,
  Proposal: 50,
  Negotiation: 75,
  Won: 100,
  Lost: 0,
};
export type Stage = (typeof stages)[number];
export type Kind = "organizations" | "contacts" | "deals";
export type Organization = {
  id: number;
  name: string;
  website: string;
  industry: string;
  notes: string;
};
export type Contact = {
  id: number;
  name: string;
  organization_id: number;
  status: (typeof statuses)[number];
  email: string;
  phone: string;
  job_title: string;
};
export type Deal = {
  id: number;
  name: string;
  organization_id: number;
  main_contact_id: number | null;
  stage: Stage;
  value_cents: number;
  probability: number;
  expected_close: string;
  actual_close: string | null;
  position: number;
  late: boolean;
  revision: string;
};
export type RecordData = Organization | Contact | Deal;
export type Profile = { id: number; name: string };
export type Workspace = {
  profile: Profile;
  organizations: Organization[];
  contacts: Contact[];
  deals: Deal[];
  today: string;
};
export type Activity = {
  id: number;
  type: string;
  description: string;
  occurred_at: string;
  follow_up: string | null;
  done: number;
  contact_id: number | null;
  deal_id: number | null;
  source: "activity" | "stage";
};
export type FeedItem = Activity & {
  owner_kind: "contacts" | "deals";
  owner_id: number;
  owner_name: string;
  overdue?: boolean;
};
export type Totals = {
  count: number;
  value_cents: number;
  weighted_cents: number;
};
export type Board = {
  deals: Deal[];
  open: Totals;
  stages: Record<Stage, Totals>;
};
export type Month = { month: string; count: number; value_cents: number };
export type DashboardData = {
  today: string;
  open: Totals;
  funnel: Partial<Record<Stage, number>>;
  months: Month[];
  followups: FeedItem[];
  recent: FeedItem[];
};
type ImpactRecord = { id: number; name: string };
export type Impact = {
  token: string;
  removed: Record<string, ImpactRecord[]>;
  cleared: ImpactRecord[];
};

export const titles: Record<Kind, string> = {
  organizations: "Organizations",
  contacts: "Contacts",
  deals: "Deals",
};
export const singular: Record<Kind, string> = {
  organizations: "organization",
  contacts: "contact",
  deals: "deal",
};
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const money = (cents: number) => "US" + currency.format(cents / 100);
export const calendarDate = (date: string) => new Date(date + "T12:00:00");
export const dateLabel = (date: string) =>
  calendarDate(date.slice(0, 10)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
export const monthLabel = (date: string) =>
  calendarDate(date).toLocaleDateString("en-US", { month: "short" });
export const fullDate = (date: string) =>
  calendarDate(date).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
export const isOpen = (stage: Stage) => stage !== "Won" && stage !== "Lost";
export const contactsFor = (contacts: Contact[], organizationId: number) =>
  contacts.filter((contact) => contact.organization_id === organizationId);

export function summarize(deals: Deal[]): Totals {
  return {
    count: deals.length,
    value_cents: deals.reduce((sum, deal) => sum + deal.value_cents, 0),
    weighted_cents: Math.round(
      deals.reduce(
        (sum, deal) => sum + deal.value_cents * deal.probability,
        0,
      ) / 100,
    ),
  };
}

export function movePreview(
  board: Board,
  id: number,
  stage: Stage,
  beforeId: number | null,
  today: string,
): Board {
  const current = board.deals.find((deal) => deal.id === id);
  if (!current || id === beforeId) return board;
  const previous = board.deals.filter((deal) => deal.id !== id);
  const lanes = stages.map((lane) => {
    const deals = previous.filter((deal) => deal.stage === lane);
    if (lane === stage) {
      const before = deals.findIndex((deal) => deal.id === beforeId);
      if (beforeId !== null && before < 0) return null;
      deals.splice(before < 0 ? deals.length : before, 0, {
        ...current,
        stage,
        probability:
          current.stage === stage ? current.probability : probabilities[stage],
        late: isOpen(stage) && current.expected_close < today,
      });
    }
    return deals.map((deal, position) => ({ ...deal, position }));
  });
  if (lanes.some((lane) => lane === null)) return board;
  const deals = lanes.flatMap((lane) => lane ?? []);
  return {
    deals,
    open: summarize(deals.filter((deal) => isOpen(deal.stage))),
    stages: Object.fromEntries(
      stages.map((lane) => [
        lane,
        summarize(deals.filter((deal) => deal.stage === lane)),
      ]),
    ) as Board["stages"],
  };
}
