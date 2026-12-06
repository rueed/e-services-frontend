import { useEffect, useRef, useState } from 'react';

let scriptRequest;

function loadRecaptcha() {
  if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
  if (!scriptRequest) {
    scriptRequest = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = window.setTimeout(fail, 15000);

      function fail() {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error('Unable to load reCAPTCHA.'));
      }

      script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
      script.async = true;
      script.onerror = fail;
      script.onload = () => window.grecaptcha?.ready(() => {
        window.clearTimeout(timeout);
        resolve(window.grecaptcha);
      });
      document.head.append(script);
    }).catch(error => {
      scriptRequest = undefined;
      throw error;
    });
  }
  return scriptRequest;
}

export default function RecaptchaCheckbox({ siteKey, resetRef, onChange, onError }) {
  const container = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const widget = document.createElement('div');
    container.current.append(widget);
    let disposed = false;
    let reset;

    loadRecaptcha().then(api => {
      if (disposed) return;
      const id = api.render(widget, {
        sitekey: siteKey,
        size: 'compact',
        callback: token => { if (!disposed) onChange(token); },
        'expired-callback': () => { if (!disposed) onError('reCAPTCHA expired. Complete the checkbox again.'); },
        'error-callback': () => { if (!disposed) onError('reCAPTCHA could not connect. Check your connection and try again.'); },
      });
      reset = () => api.reset(id);
      resetRef.current = reset;
      setStatus('ready');
    }).catch(() => {
      if (!disposed) setStatus('failed');
    });

    return () => {
      disposed = true;
      resetRef.current = null;
      reset?.();
      widget.remove();
    };
  }, [attempt, onChange, onError, resetRef, siteKey]);

  return <div>
    <div ref={container} />
    {status === 'loading' && <p className="muted-text" role="status">Loading reCAPTCHA…</p>}
    {status === 'failed' && <>
      <p className="error-text" role="alert">reCAPTCHA could not load. Check your connection and try again.</p>
      <button type="button" className="btn btn-secondary" onClick={() => {
        setStatus('loading');
        setAttempt(value => value + 1);
      }}>Retry reCAPTCHA</button>
    </>}
  </div>;
}
