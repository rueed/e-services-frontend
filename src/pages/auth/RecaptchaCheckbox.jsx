import { useEffect, useRef, useState } from 'react';

let scriptRequest;
let scriptAttempt = 0;

function loadRecaptcha() {
  if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
  if (!scriptRequest) {
    scriptRequest = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const callbackName = `onEservicesRecaptchaLoad${++scriptAttempt}`;
      const timeout = window.setTimeout(fail, 15000);

      function cleanup() {
        window.clearTimeout(timeout);
        delete window[callbackName];
      }

      function fail() {
        cleanup();
        script.remove();
        reject(new Error('Unable to load reCAPTCHA.'));
      }

      window[callbackName] = () => {
        if (typeof window.grecaptcha?.render !== 'function') {
          fail();
          return;
        }
        cleanup();
        resolve(window.grecaptcha);
      };
      script.src = `https://www.google.com/recaptcha/api.js?onload=${callbackName}&render=explicit`;
      script.async = true;
      script.defer = true;
      script.onerror = fail;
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
