import { NavLink } from "react-router-dom";
import { useLanguage } from "../context/language-context.js";

export default function CowFinanceTabs() {
  const { t } = useLanguage();

  return (
    <nav className="cow-finance-tabs" aria-label={t.cowFinance.navigation}>
      <NavLink end to="/finance">
        {t.financePage.dashboardTitle}
      </NavLink>
      <NavLink end to="/finance/cow">
        {t.cowFinance.income}
      </NavLink>
      <NavLink to="/finance/cow/expenses">
        {t.cowFinance.expenses}
      </NavLink>
    </nav>
  );
}
