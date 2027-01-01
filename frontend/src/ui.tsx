import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { message } from "./api";
import { dateLabel } from "./model";

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

export function Form({
  children,
  onClose,
  action = "Save changes",
  onSave,
}: {
  children: ReactNode;
  onClose: () => void;
  action?: string;
  onSave: (data: FormData) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await onSave(data);
      onClose();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="form">
      {children}
      {error && <ErrorBanner text={error} />}
      <div className="actions form-actions">
        <button
          type="button"
          className="quiet"
          onClick={onClose}
          disabled={pending}
        >
          Cancel
        </button>
        <button className="button" disabled={pending}>
          {pending ? "Saving…" : action}
        </button>
      </div>
    </form>
  );
}

export function ErrorBanner({
  text,
  retry,
}: {
  text: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="error">
      {text}
      {retry && (
        <button className="quiet" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      {label}
      {children}
    </label>
  );
}

export function Heading({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <header className="heading">
      <div>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      <div className="actions">{children}</div>
    </header>
  );
}

export function DateText({ value }: { value: string }) {
  return <time dateTime={value}>{dateLabel(value)}</time>;
}
