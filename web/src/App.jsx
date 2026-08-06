import { useEffect, useState } from "react";
import { Routes, Route, Link } from "react-router-dom";
import Dashboard from "./pages/Dashboard.jsx";
import StockDetail from "./pages/StockDetail.jsx";
import { getAuthStatus } from "./api.js";

export default function App() {
  const [authState, setAuthState] = useState("checking"); // checking | ok | error

  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const status = await getAuthStatus();
        if (!cancelled) setAuthState(status?.authenticated ? "ok" : "error");
      } catch {
        if (!cancelled) setAuthState("error");
      }
    }
    check();
    const interval = setInterval(check, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          My Portfolio
        </Link>
      </header>

      {authState === "error" && (
        <div className="banner banner-warn">
          Not connected to IBKR. Open{" "}
          <a href="https://localhost:5000" target="_blank" rel="noreferrer">
            https://localhost:5000
          </a>{" "}
          and log in, then refresh this page.
        </div>
      )}

      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/stock/:conid" element={<StockDetail />} />
        </Routes>
      </main>
    </div>
  );
}
