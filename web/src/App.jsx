import { useEffect, useState } from "react";
import { Routes, Route, Link, NavLink } from "react-router-dom";
import Dashboard from "./pages/Dashboard.jsx";
import StockDetail from "./pages/StockDetail.jsx";
import Chat from "./pages/Chat.jsx";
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
        <div className="topbar-inner">
          <Link to="/" className="brand">
            My Portfolio
          </Link>
          <nav className="nav-tabs">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `nav-tab ${isActive ? "active" : ""}`}
            >
              Dashboard
            </NavLink>
            <NavLink
              to="/chat"
              className={({ isActive }) => `nav-tab ${isActive ? "active" : ""}`}
            >
              AI Chat
            </NavLink>
          </nav>
        </div>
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
          <Route path="/chat" element={<Chat />} />
        </Routes>
      </main>
    </div>
  );
}
