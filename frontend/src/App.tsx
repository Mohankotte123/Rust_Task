import { useEffect, useState } from "react";
import { ApiError, getHealth } from "./api/client";
import type { HealthResponse } from "./types";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getHealth()
      .then((result) => {
        if (!cancelled) {
          setHealth(result);
        }
      })
      .catch((caught: unknown) => {
        if (cancelled) {
          return;
        }
        if (caught instanceof ApiError) {
          setError(caught.message);
          return;
        }
        setError("Unable to reach the API");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main>
      <h1>Merchmix Starter</h1>
      <p className="muted">Retail operations and inventory planning</p>
      <section>
        <h2>API health</h2>
        {error ? <p className="error">{error}</p> : null}
        {health ? (
          <p>
            Status: <strong>{health.status}</strong>
            <br />
            Database: <strong>{health.database}</strong>
          </p>
        ) : null}
        {!health && !error ? <p className="muted">Checking API…</p> : null}
      </section>
    </main>
  );
}
