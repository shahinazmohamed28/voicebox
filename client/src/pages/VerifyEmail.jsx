import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n';

export default function VerifyEmail() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState(token ? 'working' : 'missing');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then(() => setState('done'))
      .catch((err) => { setError(err.message); setState('failed'); });
  }, [token]);

  return (
    <div className="page" style={{ maxWidth: 620 }}>
      <div className="card" style={{ textAlign: 'center', padding: '48px 26px' }}>
        {state === 'working' && (
          <>
            <div className="spinner" style={{ margin: '0 auto 14px' }} />
            <h2>{t('Verifying your email…')}</h2>
          </>
        )}
        {state === 'done' && (
          <>
            <div style={{ fontSize: 44 }}>✅</div>
            <h2>{t('Email verified — you can log in now.')}</h2>
            <Link className="btn btn-primary" to="/login">{t('Go to login')}</Link>
          </>
        )}
        {state === 'missing' && (
          <>
            <div style={{ fontSize: 44 }}>🔗</div>
            <h2>{t('This activation link is invalid or has expired.')}</h2>
            <p className="page-sub">{t('Log in and ask for a new activation email from the banner at the top.')}</p>
            <Link className="btn btn-ghost" to="/login">{t('Go to login')}</Link>
          </>
        )}
        {state === 'failed' && (
          <>
            <div style={{ fontSize: 44 }}>⚠️</div>
            <h2>{t('This activation link is invalid or has expired.')}</h2>
            {error && <p className="page-sub">{error}</p>}
            <Link className="btn btn-ghost" to="/login">{t('Go to login')}</Link>
          </>
        )}
      </div>
    </div>
  );
}
