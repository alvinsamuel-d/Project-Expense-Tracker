import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './context/AppContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Transactions from './pages/Transactions.jsx';
import AddTransaction from './pages/AddTransaction.jsx';
import ImportSms from './pages/ImportSms.jsx';
import Budgets from './pages/Budgets.jsx';
import Categories from './pages/Categories.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Admin from './pages/Admin.jsx';
import Recurring from './pages/Recurring.jsx';
import Accounts from './pages/Accounts.jsx';
import Goals from './pages/Goals.jsx';
import Groups from './pages/Groups.jsx';
import Security from './pages/Security.jsx';
import ForcedPinChange from './pages/ForcedPinChange.jsx';
import Calendar from './pages/Calendar.jsx';
import Assets from './pages/Assets.jsx';
import Home from './pages/Home.jsx';
import Charts from './pages/Charts.jsx';
import Profile from './pages/Profile.jsx';
import Statements from './pages/Statements.jsx';

export default function App() {
  const { session, mode, user, mustChangePin } = useApp();
  if (!session) return <Login />;
  if (mustChangePin) return <ForcedPinChange />;
  const isAdmin = mode === 'cloud' && user?.role === 'ADMIN';
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="charts" element={<Charts />} />
        <Route path="profile" element={<Profile />} />
        <Route path="statements" element={<Statements />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="add" element={<AddTransaction />} />
        <Route path="import" element={<ImportSms />} />
        <Route path="budgets" element={<Budgets />} />
        <Route path="categories" element={<Categories />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="assets" element={<Assets />} />
        <Route path="recurring" element={<Recurring />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="goals" element={<Goals />} />
        <Route path="groups" element={<Groups />} />
        <Route path="security" element={<Security />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        {isAdmin && <Route path="admin" element={<Admin />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
