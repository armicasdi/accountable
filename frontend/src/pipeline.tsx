import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { GripVertical, MoreHorizontal, Plus } from "lucide-react";
import { api, message } from "./api";
import {
  money,
  movePreview,
  stages,
  type Board,
  type Deal,
  type Stage,
  type Workspace,
} from "./model";
import { RecordForm } from "./record-forms";
import { DateText, ErrorBanner, Field, Form, Heading, Modal } from "./ui";

type Props = { workspace: Workspace; refresh: () => Promise<void> };
type Destination = { stage: Stage; before: number | null };
export async function persistMove(
  current: Board,
  id: number,
  destination: Destination,
  today: string,
  setBoard: (board: Board) => void,
  save: () => Promise<Board>,
) {
  const preview = movePreview(
    current,
    id,
    destination.stage,
    destination.before,
    today,
  );
  if (preview === current) return;
  setBoard(preview);
  try {
    setBoard(await save());
  } catch (error) {
    setBoard(current);
    throw error;
  }
}

export function Pipeline({ workspace, refresh }: Props) {
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState("");
  const [active, setActive] = useState<number>();
  const [creating, setCreating] = useState<Stage>();
  const [moving, setMoving] = useState<Deal>();
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  function load(signal?: AbortSignal) {
    return api<Board>("pipeline", "GET", undefined, signal).then(
      (result) => {
        if (signal?.aborted) return;
        setBoard(result);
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
  async function move(id: number, destination: Destination) {
    if (!board || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await persistMove(board, id, destination, workspace.today, setBoard, () =>
        api<Board>(`deals/${id}/move`, "POST", {
          stage: destination.stage,
          before_id: destination.before,
        }),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function drop(event: DragEndEvent) {
    setActive(undefined);
    const destination = event.over?.data.current as Destination | undefined;
    if (!destination) return;
    try {
      await move(Number(event.active.id), destination);
    } catch (failure) {
      setError(message(failure));
    }
  }
  const activeDeal = board?.deals.find((deal) => deal.id === active);
  const company = (deal: Deal) =>
    workspace.organizations.find((item) => item.id === deal.organization_id)
      ?.name ?? "";
  return (
    <>
      <Heading title="Pipeline">
        <button
          className="button"
          disabled={pending}
          onClick={() => setCreating("New")}
        >
          <Plus size={16} /> Add deal
        </button>
      </Heading>
      {error && (
        <ErrorBanner text={error} retry={!board ? () => load() : undefined} />
      )}
      {!board && !error && <p role="status">Loading pipeline…</p>}
      {board && (
        <>
          <div className="board-summary" aria-live="polite">
            <span>{board.open.count} open deals</span>
            <span>
              Open value{" "}
              <strong className="number">
                {money(board.open.value_cents)}
              </strong>
            </span>
            <span>
              Expected revenue{" "}
              <strong className="number">
                {money(board.open.weighted_cents)}
              </strong>
            </span>
          </div>
          <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={(event) => setActive(Number(event.active.id))}
            onDragEnd={drop}
            onDragCancel={() => setActive(undefined)}
          >
            <div
              className="board-scroll"
              role="region"
              aria-label="Pipeline board"
            >
              <div className="board">
                {stages.map((stage) => {
                  const totals = board.stages[stage];
                  const deals = board.deals.filter(
                    (deal) => deal.stage === stage,
                  );
                  return (
                    <section
                      className="lane"
                      key={stage}
                      aria-label={stage}
                      style={
                        {
                          "--stage": `var(--stage-${stage.toLowerCase()})`,
                        } as CSSProperties
                      }
                    >
                      <header className="lane-header">
                        <h2>
                          <i className="stage-dot" />
                          {stage}
                          <span className="number lane-count">
                            {totals.count}
                          </span>
                        </h2>
                        <dl>
                          <div>
                            <dt>Value</dt>
                            <dd className="number">
                              {money(totals.value_cents)}
                            </dd>
                          </div>
                          <div>
                            <dt>Expected</dt>
                            <dd className="number">
                              {money(totals.weighted_cents)}
                            </dd>
                          </div>
                        </dl>
                      </header>
                      <div
                        className="card-list"
                        role="group"
                        aria-label={`${stage} deal cards`}
                      >
                        {deals.map((deal) => (
                          <DropTarget
                            key={deal.id}
                            stage={stage}
                            before={deal.id}
                            active={active !== undefined && active !== deal.id}
                          >
                            <DraggableDeal
                              deal={deal}
                              company={company(deal)}
                              disabled={pending}
                              onMove={() => setMoving(deal)}
                            />
                          </DropTarget>
                        ))}
                        <DropTarget
                          stage={stage}
                          before={null}
                          active={active !== undefined}
                          end
                        />
                      </div>
                      <button
                        className="text-button lane-add"
                        aria-label={`Add deal to ${stage}`}
                        disabled={pending}
                        onClick={() => setCreating(stage)}
                      >
                        + Add deal
                      </button>
                    </section>
                  );
                })}
              </div>
            </div>
            <DragOverlay dropAnimation={null}>
              {activeDeal && (
                <DealCard deal={activeDeal} company={company(activeDeal)} />
              )}
            </DragOverlay>
          </DndContext>
        </>
      )}
      {creating && (
        <RecordForm
          kind="deals"
          stage={creating}
          workspace={workspace}
          onClose={() => setCreating(undefined)}
          refresh={async () => {
            await refresh();
            await load();
          }}
        />
      )}
      {moving && board && (
        <MoveDialog
          deal={moving}
          board={board}
          onClose={() => setMoving(undefined)}
          onMove={(destination) => move(moving.id, destination)}
        />
      )}
    </>
  );
}

function DropTarget({
  stage,
  before,
  active,
  end,
  children,
}: Destination & { active: boolean; end?: boolean; children?: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${stage}/${before ?? "end"}`,
    data: { stage, before },
    disabled: !active,
  });
  return (
    <div
      ref={setNodeRef}
      className={`drop-target ${end ? "drop-end" : ""} ${isOver ? "drop-over" : ""}`}
      data-drop={before ?? "end"}
    >
      {children}
    </div>
  );
}

function DraggableDeal({
  deal,
  company,
  onMove,
  disabled,
}: {
  deal: Deal;
  company: string;
  onMove: () => void;
  disabled: boolean;
}) {
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } =
    useDraggable({ id: deal.id, disabled });
  return (
    <div ref={setNodeRef} className={isDragging ? "drag-source" : ""}>
      <DealCard
        deal={deal}
        company={company}
        actions={
          <>
            <button
              className="icon-button drag-handle"
              type="button"
              ref={setActivatorNodeRef}
              {...listeners}
              aria-label={`Drag ${deal.name}`}
              tabIndex={-1}
              disabled={disabled}
            >
              <GripVertical size={14} />
            </button>
            <button
              className="icon-button"
              aria-label={`Move ${deal.name}`}
              onClick={onMove}
              disabled={disabled}
            >
              <MoreHorizontal size={15} />
            </button>
          </>
        }
      />
    </div>
  );
}

function DealCard({
  deal,
  company,
  actions,
}: {
  deal: Deal;
  company: string;
  actions?: ReactNode;
}) {
  return (
    <article className="deal-card">
      <div className="card-heading">
        {actions ? (
          <Link to={`/deals/${deal.id}`}>{deal.name}</Link>
        ) : (
          <strong>{deal.name}</strong>
        )}
        {actions && <div className="card-actions">{actions}</div>}
      </div>
      <p>{company}</p>
      <strong className="number card-value">{money(deal.value_cents)}</strong>
      <div className="date-line">
        <DateText value={deal.expected_close} />
        {deal.late && <span className="late">Late</span>}
      </div>
    </article>
  );
}

function MoveDialog({
  deal,
  board,
  onClose,
  onMove,
}: {
  deal: Deal;
  board: Board;
  onClose: () => void;
  onMove: (destination: Destination) => Promise<void>;
}) {
  const [stage, setStage] = useState(deal.stage);
  const available = board.deals.filter(
    (item) => item.stage === stage && item.id !== deal.id,
  );
  return (
    <Modal title={`Move ${deal.name}`} onClose={onClose}>
      <Form
        onSave={(data) =>
          onMove({ stage, before: Number(data.get("before")) || null })
        }
        onClose={onClose}
        action="Move deal"
      >
        <Field label="Stage">
          <select
            value={stage}
            onChange={(event) => setStage(event.target.value as Stage)}
          >
            {stages.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </Field>
        <Field label="Position">
          <select key={stage} name="before">
            <option value="">End of column</option>
            {available.map((item) => (
              <option key={item.id} value={item.id}>
                Before {item.name}
              </option>
            ))}
          </select>
        </Field>
      </Form>
    </Modal>
  );
}
