import { useCallback, useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import {
  Building2,
  Check,
  ContactRound,
  Gauge,
  Kanban,
  Moon,
  Tag,
} from "lucide-react";
import { api, message } from "./api";
import { Dashboard } from "./dashboard";
import { Pipeline } from "./pipeline";
import { RecordDetail, RecordList } from "./records";
import { ErrorBanner, Field, Form, Modal } from "./ui";
import { type Kind, type Workspace } from "./model";
import { applyTheme, saveTheme, type Theme } from "./theme";

const kinds: Kind[] = ["organizations", "contacts", "deals"];
const navigation = [
  { route: "/", label: "Dashboard", Icon: Gauge },
  { route: "/organizations", label: "Organizations", Icon: Building2 },
  { route: "/contacts", label: "Contacts", Icon: ContactRound },
  { route: "/deals", label: "Deals", Icon: Tag },
  { route: "/pipeline", label: "Pipeline", Icon: Kanban },
];

export function Accountable({
  initialTheme = "light",
}: {
  initialTheme?: Theme;
}) {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const { pathname } = useLocation();

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    applyTheme(next);
    setTheme(next);
    saveTheme(next);
  }

  const load = useCallback((afterSave = false, signal?: AbortSignal) => {
    return api<Workspace>("workspace", "GET", undefined, signal).then(
      (result) => {
        if (signal?.aborted) return;
        setWorkspace(result);
        setError("");
      },
      (failure: unknown) => {
        if (!signal?.aborted)
          setError(
            afterSave
              ? "Changes were saved, but this view could not refresh. Try loading it again."
              : message(failure),
          );
      },
    );
  }, []);
  const refresh = () => load(true);
  useEffect(() => {
    const controller = new AbortController();
    void load(false, controller.signal);
    window.scrollTo(0, 0);
    return () => controller.abort();
  }, [load, pathname]);
  const name = workspace?.profile.name;
  return (
    <div className="shell">
      <aside className="rail">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Check size={17} strokeWidth={2.4} />
          </span>
          Accountable
        </Link>
        <nav aria-label="Main navigation">
          {navigation.map(({ route, label, Icon }) => (
            <NavLink key={route} to={route} end={route === "/"}>
              <Icon size={16} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="rail-footer">
          <button
            type="button"
            className="theme-toggle"
            role="switch"
            aria-checked={theme === "dark"}
            onClick={toggleTheme}
          >
            <Moon size={16} aria-hidden="true" />
            Dark mode
            <span className="theme-track" aria-hidden="true" />
          </button>
          {name && (
            <button className="profile" onClick={() => setProfile(true)}>
              <span className="avatar" aria-hidden="true">
                {name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <span>
                <strong>{name}</strong>
                <small>Local profile</small>
              </span>
            </button>
          )}
        </div>
      </aside>
      <main>
        {error && (
          <ErrorBanner
            text={error}
            retry={() => {
              void load();
            }}
          />
        )}
        {!workspace && !error && <p role="status">Loading Accountable…</p>}
        {workspace && (
          <Routes>
            <Route index element={<Dashboard workspace={workspace} />} />
            <Route
              path="pipeline"
              element={<Pipeline workspace={workspace} refresh={refresh} />}
            />
            {kinds.map((kind) => (
              <Route key={kind} path={kind}>
                <Route
                  index
                  element={
                    <RecordList
                      key={kind}
                      kind={kind}
                      workspace={workspace}
                      refresh={refresh}
                    />
                  }
                />
                <Route
                  path=":id"
                  element={
                    <RecordDetail
                      key={pathname}
                      kind={kind}
                      workspace={workspace}
                      refresh={refresh}
                    />
                  }
                />
              </Route>
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
      {profile && (
        <Modal title="Local profile" onClose={() => setProfile(false)}>
          <Form
            action="Save profile"
            onClose={() => setProfile(false)}
            onSave={async (form) => {
              await api("profile", "PUT", { name: form.get("name") });
              await refresh();
            }}
          >
            <Field label="Display name">
              <input name="name" required maxLength={240} defaultValue={name} />
            </Field>
          </Form>
        </Modal>
      )}
    </div>
  );
}
