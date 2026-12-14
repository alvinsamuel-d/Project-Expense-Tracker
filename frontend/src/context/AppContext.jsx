import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { cloudLogin, cloudRegister, cloudVerifyTwoFactor, createCloudStore } from '../lib/cloudStore.js';
import { openLocalDb } from '../lib/localDb.js';
import { changeLocalPin, loginLocal, registerLocal } from '../lib/localAuth.js';
import { seedDemoData } from '../lib/demoData.js';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const LOCK_AFTER_MS = 5 * 60 * 1000; // sign out after 5 minutes without activity

function readPref(key, fallback) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : v === '1'; } catch { return fallback; }
}
function writePref(key, value) {
  try { localStorage.setItem(key, value ? '1' : '0'); } catch { /* storage may be blocked */ }
}

let dbPromise;
const getDb = () => (dbPromise ||= openLocalDb());

export function AppProvider({ children }) {
  // The session (token or encryption key) lives only in memory: a page refresh asks for the PIN again.
  const [session, setSession] = useState(null); // { mode, user, store }
  const [privacy, setPrivacyState] = useState(() => readPref('et.privacy', false));
  const [autoLock, setAutoLockState] = useState(() => readPref('et.autolock', true));
  const [notice, setNotice] = useState('');
  const sessionRef = useRef(null);
  sessionRef.current = session;

  const setPrivacy = useCallback((v) => { setPrivacyState(v); writePref('et.privacy', v); }, []);
  const setAutoLock = useCallback((v) => { setAutoLockState(v); writePref('et.autolock', v); }, []);

  const logout = useCallback((message = '') => {
    const s = sessionRef.current;
    if (s && s.mode === 'cloud' && s.store.logout) s.store.logout().catch(() => { /* the token may already be invalid */ });
    setSession(null);
    setNotice(typeof message === 'string' ? message : '');
  }, []);

  const startCloud = useCallback((data) => {
    const store = createCloudStore(data.token, () => {
      // the server ended this session (signed out elsewhere, PIN changed, blocked)
      setSession(null);
      setNotice('Your session ended. Please sign in again.');
    });
    setSession({ mode: 'cloud', user: data.user, store, mustChangePin: !!data.mustChangePin });
    if (!data.mustChangePin) store.runRecurring().catch(() => { /* the nightly job also does this */ });
  }, []);

  /** Called after a successful PIN change in cloud mode. */
  const pinChanged = useCallback(() => {
    setSession((s) => (s ? { ...s, mustChangePin: false } : s));
  }, []);

  const signIn = useCallback(async ({ mode, identifier, pin }) => {
    setNotice('');
    if (mode === 'cloud') {
      const data = await cloudLogin(identifier, pin);
      if (data.twoFactorRequired) return { twoFactor: data.challengeToken };
      startCloud(data);
    } else {
      const { store, user } = await loginLocal(await getDb(), { username: identifier, pin });
      setSession({ mode: 'local', user, store });
    }
    return {};
  }, [startCloud]);

  /** Second step of a two-step cloud login. */
  const verifyTwoFactor = useCallback(async (challengeToken, code) => {
    startCloud(await cloudVerifyTwoFactor(challengeToken, code));
  }, [startCloud]);

  /** Changes the PIN. Local mode re-encrypts the data and then signs out; cloud mode ends other sessions on the server. */
  const changePin = useCallback(async (currentPin, newPin) => {
    const s = sessionRef.current;
    if (s.mode === 'cloud') {
      await s.store.changePin(currentPin, newPin);
      pinChanged();
    } else {
      await changeLocalPin(await getDb(), { username: s.user.email, currentPin, newPin });
      setSession(null);
      setNotice('PIN changed. Sign in with your new PIN.');
    }
  }, [pinChanged]);

  const register = useCallback(async ({ mode, name, identifier, pin }) => {
    setNotice('');
    if (mode === 'cloud') {
      startCloud(await cloudRegister(name, identifier, pin));
    } else {
      const { store, user } = await registerLocal(await getDb(), { username: identifier, name, pin });
      setSession({ mode: 'local', user, store });
    }
  }, [startCloud]);

  /** Demo / test mode: signs in as a demo user. Cloud needs the backend dev profile; local seeds sample data. */
  const startDemo = useCallback(async (mode) => {
    setNotice('');
    if (mode === 'cloud') {
      startCloud(await cloudLogin('demo@expense.app', '1234'));
      return;
    }
    const db = await getDb();
    const exists = await db.getProfile('demo');
    if (exists) {
      const { store, user } = await loginLocal(db, { username: 'demo', pin: '1234' });
      setSession({ mode: 'local', user, store });
    } else {
      const { store, user } = await registerLocal(db, { username: 'demo', name: 'Demo User', pin: '1234' });
      await seedDemoData(store);
      setSession({ mode: 'local', user, store });
    }
  }, [startCloud]);

  // Auto sign-out after inactivity
  useEffect(() => {
    if (!session || !autoLock) return undefined;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => logout('Signed out after 5 minutes of inactivity.'), LOCK_AFTER_MS);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [session, autoLock, logout]);

  const value = useMemo(() => ({
    session, store: session?.store, user: session?.user, mode: session?.mode,
    privacy, setPrivacy, autoLock, setAutoLock, notice, setNotice, mustChangePin: !!session?.mustChangePin,
    signIn, register, startDemo, logout, getDb, verifyTwoFactor, changePin,
  }), [session, privacy, setPrivacy, autoLock, setAutoLock, notice, signIn, register, startDemo, logout, verifyTwoFactor, changePin]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
