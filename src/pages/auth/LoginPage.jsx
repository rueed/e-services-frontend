import { useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import SessionStatus from '../../components/SessionStatus';
import BrandMark from '../../components/BrandMark';
import Icon from '../../components/Icon';
import officePhoto from '../../assets/login-office.png';
import './login.css';

function LoginSlide({ onOpen }) {
  const drag = useRef(null);
  const moved = useRef(false);
  const [offset, setOffset] = useState(0);

  function move(event) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const distance = event.clientX - start.x;
    if (Math.abs(distance) > 5) moved.current = true;
    const value = Math.max(0, Math.min(start.limit, distance));
    setOffset(value);
    return value / start.limit;
  }

  function reset() {
    drag.current = null;
    setOffset(0);
  }

  return <button type="button" className="login-slide" aria-controls="login-panel"
    style={{ '--offset': offset + 'px' }}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      const track = event.currentTarget;
      moved.current = false;
      drag.current = { id: event.pointerId, x: event.clientX, limit: track.clientWidth - track.firstElementChild.offsetWidth - 12 };
      track.setPointerCapture(event.pointerId);
    }}
    onPointerMove={move}
    onPointerUp={event => {
      if (drag.current?.id !== event.pointerId) return;
      const progress = move(event);
      reset();
      if (progress >= 0.65) onOpen();
    }}
    onPointerCancel={reset}
    onClick={event => { if (!event.detail || !moved.current) onOpen(); }}>
    <span className="slide-thumb"><Icon name="arrow" size={28} /></span>
    <span>Slide to log in</span>
    <span className="slide-hint" aria-hidden="true">›</span>
  </button>;
}

// Where to go after logging in: the page a link asked for (ProtectedRoute passes it), but
// only a path inside this app ("/performance/..."), never "//other-site" or a full URL.
function returnPath(state) {
  const from = typeof state?.from === 'string' ? state.from : '';
  return from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/\\') && from !== '/login' ? from : '/';
}

export default function LoginPage() {
  const { user, loading, sessionError, login, logoutError } = useAuth();
  const { state } = useLocation();
  const target = returnPath(state);
  // coming from a link (e.g. an email): show the login form straight away
  const [open, setOpen] = useState(Boolean(state?.passwordCreated || state?.adminRoleRemoved || target !== '/'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const errorRef = useRef(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    setError('');
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    pending.current = true;
    setSubmitting(true);
    try { await login(email.trim(), password); }
    catch (failure) {
      setError(failure.message);
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  if (loading || sessionError) return <SessionStatus />;
  if (user) return <Navigate to={target} replace />;
  return <main className={open ? "login-split login-open" : "login-split"}>
    <section className="login-intro" aria-label="E-Services">

      <div className="login-brand"><BrandMark /> E-Services</div>
      <div className="login-intro-copy">
        <h1>A clear path to<br />your <span>best work.</span></h1>
        <p>Access your performance tools and timesheet in one place.</p>
        {!open && <LoginSlide onOpen={() => setOpen(true)} />}
      </div>
    </section>
    <div className="office-frame">
      <img className="login-office" src={officePhoto} alt="" fetchPriority="high" />
    </div>
    {open && <div className="login-form-panel" id="login-panel">
      <section className="card login-card" aria-labelledby="login-title">
        <button type="button" className="login-return" disabled={submitting} onClick={() => {
          setShowPassword(false);
          setOpen(false);
        }}><Icon name="arrow" size={19} /> Back</button>
        <h2 id="login-title">Welcome back</h2>
        <p className="muted-text">Log in with your work account to continue.</p>
        {state?.adminRoleRemoved === true && <p className="login-success" role="status">Your Admin role was removed. Log in again to continue.</p>}
        {state?.passwordCreated === true && <p className="login-success" role="status">Your password has been created. Log in with your email and new password.</p>}
        {logoutError && <p className="error-text" role="alert">{logoutError}</p>}
        <form onSubmit={handleSubmit} aria-busy={submitting}>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <div className="login-field-control">
              <svg className="login-field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m4 7 8 6 8-6" />
              </svg>
              <input className="input" autoFocus id="email" name="email" type="email" autoComplete="username" placeholder="Enter your work email" required value={email} onChange={event => setEmail(event.target.value)} disabled={submitting} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="login-password login-field-control">
              <svg className="login-field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="5" y="10" width="14" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
              </svg>
              <input className="input" id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" required value={password} onChange={event => setPassword(event.target.value)} disabled={submitting} />
              <button type="button" className="login-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} aria-controls="password" onClick={() => setShowPassword(value => !value)}>
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                  <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
                  <circle cx="12" cy="12" r="3.2" />
                  {showPassword && <path d="M3 3l18 18" />}
                </svg>
              </button>
            </div>
          </div>
          {error && <p className="error-text" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
          <button className="btn login-submit" type="submit" disabled={submitting}>{submitting ? <span role="status">Logging in…</span> : <>Log in <Icon name="arrow" size={26} /></>}</button>
        </form>
        <p className="login-help">First time here? <Link className="login-link" to="/create-password">Create password</Link></p>
        <p className="muted-text login-help">Need access? Contact your administrator.</p>
      </section>
    </div>}
  </main>;
}
