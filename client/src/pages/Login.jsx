import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { LogoMark } from '../components/Layout';

export default function Login() {
  const { login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.includes('@')) return setError(t('Please enter a valid email address'));
    if (password.length < 8) return setError(t('Password must be at least 8 characters'));
    setBusy(true);
    try {
      const user = await login(email, password);
      const landing = { student: '/feedback', lecturer: '/dashboard', ta: '/dashboard', dean: '/dean', admin: '/admin' };
      navigate(landing[user.role] || '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-split">
        <aside className="auth-aside">
          <div>
            <LogoMark size={44} />
            <h2>{t('Honest feedback needs a safe place.')}</h2>
            <p>{t('VoiceBox keeps every rating and complaint anonymous — by design, not by promise.')}</p>
          </div>
          <ul className="auth-points">
            <li><span className="tick">✓</span><div><b>{t('Anonymous by design')}</b><span>{t('No student reference is ever stored with feedback.')}</span></div></li>
            <li><span className="tick">✓</span><div><b>{t('Track complaints privately')}</b><span>{t("Follow the dean's replies with a random code.")}</span></div></li>
            <li><span className="tick">✓</span><div><b>{t('Data that improves teaching')}</b><span>{t('Lecturers get trends, never names.')}</span></div></li>
          </ul>
        </aside>
        <form className="auth-form" onSubmit={submit}>
          <h1>{t('Welcome back')}</h1>
          <p className="sub">{t('Log in to your VoiceBox account.')}</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field">
            <span>{t('Email')}</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="field">
            <span>{t('Password')}</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? t('Logging in…') : t('Log in')}</button>
          <p className="hint" style={{ textAlign: 'center', marginTop: 18 }}>
            {t('New here?')} <Link to="/register">{t('Create an account')}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
