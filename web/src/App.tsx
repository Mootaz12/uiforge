import { A2uiSurface } from "@a2ui/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { SurfaceModel } from "@a2ui/web_core/v1_0";
import type { ReactCatalogComponent } from "@a2ui/react";
import { AgentSession } from "./session";

const SUGGESTIONS = [
  "Explain how Nginx load balancing works",
  "Compare PostgreSQL and MySQL",
  "Plan a 3 day study schedule for Docker",
];

function useSurfaces(session: AgentSession) {
  const read = () => Array.from(session.processor.getSurfaces().values());
  const [surfaces, setSurfaces] =
    useState<SurfaceModel<ReactCatalogComponent>[]>(read);
  useEffect(() => {
    const sync = () => setSurfaces(read());
    const created = session.processor.onSurfaceCreated(sync);
    const deleted = session.processor.onSurfaceDeleted(sync);
    sync();
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
  }, [session]);
  return surfaces;
}

export function App() {
  const [session] = useState(() => new AgentSession());
  const surfaces = useSurfaces(session);
  // Re-render on busy/error/label changes.
  useSyncExternalStore(
    (cb) => session.subscribe(cb),
    () => `${session.busy}|${session.error}|${session.labels.length}`,
  );
  const [text, setText] = useState("");

  const submit = (prompt: string) => {
    if (!prompt.trim() || session.busy) return;
    setText("");
    void session.ask(prompt.trim());
  };

  return (
    <main>
      <h1>uiforge</h1>
      <p className="sub">
        A small model answers with interfaces, drawn from A2UI messages.
      </p>

      <div className="turns" aria-live="polite">
        {surfaces.map((surface) => {
          const n = Number(/^turn_(\d+)/.exec(surface.id)?.[1]);
          const label = n ? session.labels[n - 1] : undefined;
          return (
            <section key={surface.id} className="exchange">
              <div className="model-row">
                <div className="model-message">
                  <A2uiSurface surface={surface} />
                </div>
              </div>
              {label && (
                <div className="user-row">
                  <div className="user-message">{label}</div>
                </div>
              )}
            </section>
          );
        })}

        {session.labels.length > surfaces.length && (
          <div className="exchange pending-exchange">
            <div className="user-row">
              <div className="user-message">
                {session.labels[surfaces.length]}
              </div>
            </div>
          </div>
        )}

        {session.busy && (
          <div className="model-row">
            <div
              className="thinking model-message"
              role="status"
              aria-label="Model is thinking"
            >
              <span>Thinking</span>
              <span className="thinking-dots" aria-hidden="true">
                <i></i>
                <i></i>
                <i></i>
              </span>
            </div>
          </div>
        )}
        {session.error && (
          <div className="model-row">
            <p className="error model-message">{session.error}</p>
          </div>
        )}
      </div>

      {surfaces.length === 0 &&
        !session.busy &&
        session.labels.length === 0 && (
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setText(s);
                  window.setTimeout(() => submit(s), 250);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask something"
          aria-label="Your message"
          autoComplete="off"
        />
        <button type="submit" disabled={session.busy}>
          Send
        </button>
      </form>
    </main>
  );
}
