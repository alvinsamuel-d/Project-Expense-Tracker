import { useApp } from '../context/AppContext.jsx';
import PinForm from '../components/PinForm.jsx';

/** Shown instead of the app after an administrator reset this account's PIN. */
export default function ForcedPinChange() {
  const { logout } = useApp();
  return (
    <div className="login-wrap">
      <div className="card login">
        <h1>Choose a new PIN</h1>
        <p className="muted">An administrator reset your PIN. Enter the temporary PIN you were given as the current PIN, then choose your own.</p>
        <PinForm submitLabel="Save new PIN" />
        <button className="link" onClick={() => logout()}>Sign out</button>
      </div>
    </div>
  );
}
