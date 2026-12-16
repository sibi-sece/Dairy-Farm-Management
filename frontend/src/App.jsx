import { Navigate, Route, Routes } from "react-router-dom";
import LanguageProvider from "./context/LanguageProvider.jsx";
import {
  ProtectedRoute,
  PublicAuthRoute,
} from "./components/AuthBoundary.jsx";
import AboutPage from "./pages/AboutPage.jsx";
import CowExpensesPage from "./pages/CowExpensesPage.jsx";
import CowFormPage from "./pages/CowFormPage.jsx";
import CowProfilePage from "./pages/CowProfilePage.jsx";
import CowsPage from "./pages/CowsPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import FinancePage from "./pages/FinancePage.jsx";
import GoatsPage from "./pages/GoatsPage.jsx";
import GoatTransactionsPage from "./pages/GoatTransactionsPage.jsx";
import MilkManagementPage from "./pages/MilkManagementPage.jsx";
import InitialAdminSetupPage from "./pages/InitialAdminSetupPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";

function App() {
  return (
    <LanguageProvider>
      <Routes>
        <Route element={<PublicAuthRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/setup" element={<InitialAdminSetupPage />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/cows" element={<CowsPage />} />
          <Route path="/cows/new" element={<CowFormPage />} />
          <Route path="/cows/:id" element={<CowProfilePage />} />
          <Route path="/cows/:id/edit" element={<CowFormPage />} />
          <Route path="/goats" element={<GoatsPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/finance/cow" element={<MilkManagementPage />} />
          <Route path="/finance/cow/expenses" element={<CowExpensesPage />} />
          <Route
            path="/finance/goat/income"
            element={<GoatTransactionsPage type="income" />}
          />
          <Route
            path="/finance/goat/expenses"
            element={<GoatTransactionsPage type="expense" />}
          />
          <Route path="/about" element={<AboutPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </LanguageProvider>
  );
}

export default App;
