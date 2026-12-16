import AppHeader from "../components/AppHeader.jsx";
import NavigationCard from "../components/NavigationCard.jsx";
import { useLanguage } from "../context/language-context.js";
import { getIndiaDateKey } from "../utils/milk.js";

function formatCurrentDate(language) {
  return new Intl.DateTimeFormat(language === "ta" ? "ta-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

export default function DashboardPage() {
  const { language, t } = useLanguage();
  const navigationItems = [
    {
      to: "/cows",
      icon: "cow",
      ...t.cards.cows,
    },
    {
      to: "/goats",
      icon: "goat",
      ...t.cards.goats,
    },
    {
      to: "/finance",
      icon: "finance",
      ...t.cards.finance,
    },
    {
      to: "/about",
      icon: "about",
      ...t.cards.about,
    },
  ];

  return (
    <div className="app-shell dashboard-shell">
      <AppHeader />
      <main className="dashboard-container">
        <section className="welcome-section">
          <p className="dashboard-label">{t.dashboard}</p>
          <h1>{t.welcome}</h1>
          <time dateTime={getIndiaDateKey()}>
            {formatCurrentDate(language)}
          </time>
        </section>

        <section className="navigation-grid" aria-label={t.dashboard}>
          {navigationItems.map((item) => (
            <NavigationCard key={item.to} {...item} />
          ))}
        </section>
      </main>
    </div>
  );
}
