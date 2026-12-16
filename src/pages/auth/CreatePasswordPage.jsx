import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { requestPasswordSetupOtp, setEmployeePassword, verifyPasswordSetupOtp } from '../../api/authApi';
import RecaptchaCheckbox from './RecaptchaCheckbox';
import './login.css';

const SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY?.trim();
const OTP_NOTICE = 'If your account is eligible, a verification code will be sent to your email.';
const RESEND_SECONDS = 60;

function PasswordField({ id, label, value, onChange, disabled, autoFocus, help }) {
  const [visible, setVisible] = useState(false);
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="login-password">
      <input className="input" id={id} type={visible ? 'text' : 'password'} autoComplete="new-password"
        autoFocus={autoFocus} aria-describedby={help ? `${id}-help` : undefined}
        value={value} onChange={event => onChange(event.target.value)} disabled={disabled} />
      <button type="button" className="login-toggle" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        aria-controls={id} aria-pressed={visible} disabled={disabled} onClick={() => setVisible(value => !value)}>
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
    {help && <small id={`${id}-help`} className="muted-text">{help}</small>}
  </div>;
}

export default function CreatePasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recaptchaToken, setRecaptchaToken] = useState('');
  const [captchaError, setCaptchaError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const deadlines = useRef(new Map());
  const verificationGrant = useRef('');
  const pending = useRef(null);
  const resetCaptcha = useRef(null);

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    if (step !== 'otp' || !resendAt) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [resendAt, step]);

  const handleCaptchaChange = useCallback(token => {
    setRecaptchaToken(token);
    setCaptchaError('');
  }, []);

  const handleCaptchaError = useCallback(message => {
    setRecaptchaToken('');
    setCaptchaError(message);
  }, []);

  async function runRequest(action) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      await action(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function sendCode() {
    const address = email.trim();
    const key = address.toLowerCase();
    const deadline = deadlines.current.get(key) ?? 0;

    function showCodeForm(nextDeadline) {
      setEmail(address);
      setOtp('');
      setResendAt(nextDeadline);
      setSecondsLeft(Math.max(0, Math.ceil((nextDeadline - Date.now()) / 1000)));
      setStep('otp');
    }

    if (Date.now() < deadline) {
      setError('');
      showCodeForm(deadline);
      return;
    }

    return runRequest(async signal => {
      await requestPasswordSetupOtp(address, signal);
      const nextDeadline = Date.now() + RESEND_SECONDS * 1000;
      deadlines.current.set(key, nextDeadline);
      showCodeForm(nextDeadline);
    });
  }

  function verifyCode(event) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the six-digit verification code.');
      return;
    }
    return runRequest(async signal => {
      setOtp('');
      verificationGrant.current = await verifyPasswordSetupOtp(email, otp, signal);
      setStep('password');
    });
  }

  function createPassword(event) {
    event.preventDefault();
    if (password.length < 8 || !password.trim()) {
      setError('Enter a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords must match.');
      return;
    }
    if (!SITE_KEY || !recaptchaToken) {
      setCaptchaError('Complete the reCAPTCHA checkbox before continuing.');
      return;
    }
    return runRequest(async signal => {
      clearPasswordForm();
      await setEmployeePassword(email, password, confirmPassword, recaptchaToken, verificationGrant.current, signal);
      verificationGrant.current = '';
      if (!signal.aborted) navigate('/login', { replace: true, state: { passwordCreated: true } });
    });
  }

  function clearPasswordForm() {
    setPassword('');
    setConfirmPassword('');
    setRecaptchaToken('');
    setCaptchaError('');
    resetCaptcha.current?.();
  }

  function editEmail() {
    verificationGrant.current = '';
    setOtp('');
    clearPasswordForm();
    setError('');
    setStep('email');
  }

  return <main className="login-page">
    <section className="card login-card password-setup" aria-labelledby="setup-title">
      <div className="login-form-brand"><span className="login-mark" aria-hidden="true">E</span> E-Services</div>
      <h2 id="setup-title">Create Password</h2>
      {step === 'email' && <p className="muted-text">Enter your work email to request a verification code.</p>}
      {step === 'otp' && <p className="muted-text" role="status">{OTP_NOTICE}</p>}
      {step === 'password' && <p className="muted-text">Your email is verified. Choose a password for your account.</p>}

      {step === 'email' && <form aria-busy={busy} onSubmit={event => {
        event.preventDefault();
        sendCode();
      }}>
        <div className="field">
          <label htmlFor="setup-email">Email address</label>
          <input autoFocus className="input" id="setup-email" type="email" autoComplete="email" required
            value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn login-submit" disabled={busy}>{busy ? 'Requesting code…' : 'Send Verification Code'}</button>
      </form>}

      {step === 'otp' && <form aria-busy={busy} onSubmit={verifyCode}>
        <div className="field">
          <label htmlFor="setup-otp">Verification code</label>
          <input autoFocus className="input" id="setup-otp" type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} aria-describedby="otp-help" value={otp} disabled={busy}
            onChange={event => setOtp(event.target.value.replace(/\D/g, ''))} />
          <small id="otp-help" className="muted-text">Enter the six-digit code for {email}. Codes expire after 5 minutes and allow up to 5 incorrect attempts.</small>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn login-submit" disabled={busy}>Verify Code</button>
        <div className="password-setup-actions">
          <button type="button" className="btn btn-secondary" disabled={busy || secondsLeft > 0} onClick={sendCode}>
            {secondsLeft > 0 ? `Resend Code (${secondsLeft}s)` : 'Resend Code'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={editEmail} disabled={busy}>Back</button>
        </div>
      </form>}

      {step === 'password' && <form aria-busy={busy} onSubmit={createPassword}>
        <PasswordField id="setup-password" label="New Password" value={password} onChange={setPassword}
          disabled={busy} autoFocus help="Use at least 8 characters." />
        <PasswordField id="setup-confirm" label="Confirm Password" value={confirmPassword} onChange={setConfirmPassword} disabled={busy} />
        {SITE_KEY ? <RecaptchaCheckbox siteKey={SITE_KEY} resetRef={resetCaptcha}
          onChange={handleCaptchaChange} onError={handleCaptchaError} /> :
          <p className="error-text" role="alert">reCAPTCHA is unavailable. Contact your administrator.</p>}
        {captchaError && <p className="error-text" role="alert">{captchaError}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn login-submit" disabled={busy || !SITE_KEY || !recaptchaToken}>
          {busy ? 'Creating password…' : 'Create Password'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={editEmail} disabled={busy}>Start Again</button>
      </form>}

      <p className="login-help"><Link className="login-link" to="/login">Back to Login</Link></p>
    </section>
  </main>;
}
