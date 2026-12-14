// "Cloud" data store: calls the Spring Boot REST API. Same methods as localStore.js.
import axios from 'axios';
import { calendarFor } from './features.js';

const BASE_URL = import.meta.env?.VITE_API_URL || '/api/v1';

function toError(err) {
  const data = err.response && err.response.data;
  const e = new Error((data && data.message) || (err.response ? 'Request failed' : 'Cannot reach the server. Is the backend running?'));
  e.status = err.response ? err.response.status : 0;
  return e;
}

function client(getToken, onUnauthorized) {
  const api = axios.create({ baseURL: BASE_URL, timeout: 20000 });
  api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
  api.interceptors.response.use((r) => r, (err) => {
    const e = toError(err);
    if (e.status === 401 && onUnauthorized && getToken()) onUnauthorized();
    return Promise.reject(e);
  });
  return api;
}

// ---- sign in / register (no token needed) ----
const anon = client(() => null);
export const cloudLogin = (email, pin) => anon.post('/auth/login', { email, pin }).then((r) => r.data);
export const cloudRegister = (name, email, pin) => anon.post('/auth/register', { name, email, pin }).then((r) => r.data);
/** Second step when two-step login is on: the challenge token from cloudLogin plus the 6-digit code. */
export const cloudVerifyTwoFactor = (challengeToken, code) => anon.post('/auth/2fa/verify', { challengeToken, code }).then((r) => r.data);
export const cloudForgotPin = (email) => anon.post('/auth/forgot-pin', { email }).then((r) => r.data);
export const cloudResetPin = (token, newPin) => anon.post('/auth/reset-pin', { token, newPin }).then(() => undefined);

const CHUNK = 500;

export function createCloudStore(token, onUnauthorized) {
  const api = client(() => token, onUnauthorized);
  const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined));

  return {
    mode: 'cloud',

    me: () => api.get('/users/me').then((r) => r.data),

    listTransactions: (params = {}) => api.get('/transactions', { params: clean(params) }).then((r) => r.data),
    createTransaction: (req) => api.post('/transactions', req).then((r) => r.data),
    updateTransaction: (id, req) => api.put(`/transactions/${id}`, req).then((r) => r.data),
    deleteTransaction: (id) => api.delete(`/transactions/${id}`).then(() => undefined),

    async createBatch(requests) {
      let saved = 0;
      let skippedDuplicates = 0;
      for (let i = 0; i < requests.length; i += CHUNK) {
        const r = await api.post('/transactions/batch', { transactions: requests.slice(i, i + CHUNK) });
        saved += r.data.saved;
        skippedDuplicates += r.data.skippedDuplicates;
      }
      return { saved, skippedDuplicates };
    },

    parseMessage: (msg) => api.post('/transactions/parse', msg).then((r) => r.data),

    async parseBatch(messages) {
      const items = [];
      let unparseable = 0;
      for (let i = 0; i < messages.length; i += CHUNK) {
        const r = await api.post('/transactions/parse-batch', { messages: messages.slice(i, i + CHUNK) });
        items.push(...r.data.items);
        unparseable += r.data.unparseable;
      }
      return { items, unparseable };
    },

    listCategories: () => api.get('/categories').then((r) => r.data),
    createCategory: (req) => api.post('/categories', req).then((r) => r.data),
    deleteCategory: (id) => api.delete(`/categories/${id}`).then(() => undefined),

    listBudgets: (month) => api.get('/budgets', { params: clean({ month }) }).then((r) => r.data),
    saveBudget: (req) => api.post('/budgets', req).then((r) => r.data),
    deleteBudget: (id) => api.delete(`/budgets/${id}`).then(() => undefined),

    summary: (month) => api.get('/reports/summary', { params: clean({ month }) }).then((r) => r.data),
    byCategory: (month, type = 'EXPENSE') => api.get('/reports/by-category', { params: clean({ month, type }) }).then((r) => r.data),
    trend: (months = 6) => api.get('/reports/trend', { params: { months } }).then((r) => r.data),
    exportCsv: (month) => api.get('/reports/export', { params: clean({ month }), responseType: 'blob' }).then((r) => r.data),

    // ---- security ----
    logout: () => api.post('/auth/logout').then(() => undefined),
    changePin: (currentPin, newPin) => api.post('/auth/change-pin', { currentPin, newPin }).then(() => undefined),
    listSessions: () => api.get('/auth/sessions').then((r) => r.data),
    revokeSession: (id) => api.delete(`/auth/sessions/${encodeURIComponent(id)}`).then(() => undefined),
    revokeOtherSessions: () => api.post('/auth/sessions/revoke-others').then(() => undefined),
    loginHistory: () => api.get('/auth/login-history').then((r) => r.data),
    twoFactorSetup: () => api.post('/auth/2fa/setup').then((r) => r.data),
    twoFactorEnable: (code) => api.post('/auth/2fa/enable', { code }).then(() => undefined),
    twoFactorDisable: (pin, code) => api.post('/auth/2fa/disable', { pin, code }).then(() => undefined),

    // ---- calendar, assets, reminders ----
    async calendar(month) {
      // the server has no per-day endpoint; a month is small, so read it page by page and total it here
      const first = `${month}-01`;
      const [yy, mm] = month.split('-').map(Number);
      const last = `${month}-${String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, '0')}`; // real last day: 11-31 is not a valid date
      const txns = [];
      for (let page = 0; page < 50; page++) {
        const r = await api.get('/transactions', { params: { from: first, to: last, page, size: 100 } }).then((x) => x.data);
        txns.push(...r.content);
        if (page + 1 >= r.totalPages) break;
      }
      const transfers = await api.get('/transfers').then((x) => x.data);
      return calendarFor(txns, transfers, month);
    },
    assetHistory: (months = 12) => api.get('/accounts/history', { params: { months } }).then((r) => r.data),
    reminderStatus: () => api.get('/reminders/status').then((r) => r.data),
    setReminders: (value) => api.patch('/reminders/enabled', null, { params: { value } }).then((r) => r.data),
    testReminder: () => api.post('/reminders/test').then(() => undefined),

    // ---- tags and range reports ----
    byTag: (from, to) => api.get('/reports/by-tag', { params: { from, to } }).then((r) => r.data),
    rangeReport: (from, to) => api.get('/reports/range', { params: { from, to } }).then((r) => r.data),

    // ---- learned category rules ----
    listRules: () => api.get('/category-rules').then((r) => r.data),
    saveRule: (req) => api.post('/category-rules', req).then((r) => r.data),
    deleteRule: (id) => api.delete(`/category-rules/${id}`).then(() => undefined),

    // ---- accounts and transfers ----
    listAccounts: () => api.get('/accounts').then((r) => r.data),
    saveAccount: (req, id) => (id ? api.put(`/accounts/${id}`, req) : api.post('/accounts', req)).then((r) => r.data),
    deleteAccount: (id) => api.delete(`/accounts/${id}`).then(() => undefined),
    listTransfers: () => api.get('/transfers').then((r) => r.data),
    createTransfer: (req) => api.post('/transfers', req).then((r) => r.data),
    deleteTransfer: (id) => api.delete(`/transfers/${id}`).then(() => undefined),

    // ---- goals ----
    listGoals: () => api.get('/goals').then((r) => r.data),
    saveGoal: (req, id) => (id ? api.put(`/goals/${id}`, req) : api.post('/goals', req)).then((r) => r.data),
    contributeGoal: (id, amount) => api.post(`/goals/${id}/contribute`, { amount }).then((r) => r.data),
    deleteGoal: (id) => api.delete(`/goals/${id}`).then(() => undefined),

    // ---- recurring ----
    listRecurring: () => api.get('/recurring').then((r) => r.data),
    upcomingRecurring: (days = 7) => api.get('/recurring/upcoming', { params: { days } }).then((r) => r.data),
    saveRecurring: (req, id) => (id ? api.put(`/recurring/${id}`, req) : api.post('/recurring', req)).then((r) => r.data),
    setRecurringActive: (id, value) => api.patch(`/recurring/${id}/active`, null, { params: { value } }).then((r) => r.data),
    deleteRecurring: (id) => api.delete(`/recurring/${id}`).then(() => undefined),
    runRecurring: () => api.post('/recurring/run').then((r) => r.data.created),

    // ---- receipts ----
    async saveReceipt(txnId, { file }) {
      const form = new FormData();
      form.append('file', file);
      await api.post(`/transactions/${txnId}/receipt`, form);
    },
    async getReceipt(txnId) {
      const r = await api.get(`/transactions/${txnId}/receipt`, { responseType: 'blob' });
      return { contentType: r.data.type, blob: r.data };
    },
    deleteReceipt: (txnId) => api.delete(`/transactions/${txnId}/receipt`).then(() => undefined),

    // ---- move data ----
    exportAll: () => api.get('/data/export').then((r) => r.data),
    importAll: (bundle) => api.post('/data/import', bundle, { timeout: 120000 }).then((r) => r.data),

    // ---- shared groups (cloud only) ----
    listGroups: () => api.get('/groups').then((r) => r.data),
    createGroup: (name) => api.post('/groups', { name }).then((r) => r.data),
    getGroup: (id) => api.get(`/groups/${id}`).then((r) => r.data),
    deleteGroup: (id) => api.delete(`/groups/${id}`).then(() => undefined),
    addGroupMember: (id, email) => api.post(`/groups/${id}/members`, { email }).then((r) => r.data),
    addGroupExpense: (id, req) => api.post(`/groups/${id}/expenses`, req).then((r) => r.data),
    deleteGroupExpense: (id, expenseId) => api.delete(`/groups/${id}/expenses/${expenseId}`).then((r) => r.data),
    settleGroup: (id, req) => api.post(`/groups/${id}/settlements`, req).then((r) => r.data),

    // admin only
    listUsers: () => api.get('/admin/users').then((r) => r.data),
    blockUser: (id) => api.patch(`/admin/users/${id}/block`).then((r) => r.data),
    unblockUser: (id) => api.patch(`/admin/users/${id}/unblock`).then((r) => r.data),
    deleteUser: (id) => api.delete(`/admin/users/${id}`).then(() => undefined),
    resetUserPin: (id) => api.patch(`/admin/users/${id}/reset-pin`).then((r) => r.data),
    adminStats: () => api.get('/admin/stats').then((r) => r.data),
    createUser: (req) => api.post('/admin/users', req).then((r) => r.data),
    setUserRole: (id, admin) => api.patch(`/admin/users/${id}/role`, null, { params: { admin } }).then((r) => r.data),
    unlockUser: (id) => api.patch(`/admin/users/${id}/unlock`).then((r) => r.data),
    signOutUser: (id) => api.post(`/admin/users/${id}/sign-out`).then(() => undefined),
    runReminders: () => api.post('/admin/reminders/run').then((r) => r.data),
    auditLog: (page = 0, size = 25) => api.get('/admin/audit-log', { params: { page, size } }).then((r) => r.data),
  };
}
