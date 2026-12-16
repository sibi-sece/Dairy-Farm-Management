import { Link } from "react-router-dom";
import { useLanguage } from "../context/language-context.js";
import AppHeader from "./AppHeader.jsx";

export default function PageLayout({ title, children }) {
  const { t } = useLanguage();

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="page-container">
        <Link className="back-link" to="/">
          <span aria-hidden="true">←</span>
          {t.backToDashboard}
        </Link>
        <section className="page-panel">
          <h1>{title}</h1>
          {children}
        </section>
      </main>
    </div>
  );
}
