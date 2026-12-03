import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { LogoMark } from '../components/Layout';

export default function Register() {
  const { register } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', universityId: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.name.trim().length < 2) return setError(t('Please enter your full name'));
    if (!/^\d{9}$/.test(form.universityId.trim())) return setError(t('University ID must be 9 digits'));
    if (form.password.length < 8 || !/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      return setError(t('Password must be 8+ characters with letters and numbers'));
    }
    setBusy(true);
    try {
      const user = await register(form.name, form.email, form.password, form.universityId.trim());
      navigate(user.role === 'student' ? '/feedback' : '/dashboard');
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
            <h2>{t('Join your campus on VoiceBox.')}</h2>
            <p>{t('Students can self-register. Lecturer, dean and admin accounts are created by an administrator.')}</p>
          </div>
          <ul className="auth-points">
            <li><span className="tick">✓</span><div><b>{t('Rate your courses')}</b><span>{t('Once per course, per semester — always anonymous.')}</span></div></li>
            <li><span className="tick">✓</span><div><b>{t('Report serious issues')}</b><span>{t('Complaints reach the dean, never your lecturer.')}</span></div></li>
            <li><span className="tick">✓</span><div><b>{t('Lecturers grow')}</b><span>{t('Clear dashboards, zero exposure of students.')}</span></div></li>
          </ul>
        </aside>
        <form className="auth-form" onSubmit={submit}>
          <h1>{t('Create your account')}</h1>
          <p className="sub">{t('It takes less than a minute.')}</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field">
            <span>{t('Full name')}</span>
            <input type="text" value={form.name} onChange={set('name')} required />
          </label>
          <label className="field">
            <span>{t('Email')}</span>
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </label>
          <label className="field">
            <span>{t('University ID')}</span>
            <input
              type="text"
              inputMode="numeric"
              value={form.universityId}
              onChange={set('universityId')}
              placeholder="692400045"
              maxLength={9}
              required
            />
            <span className="hint">{t('9 digits. Shown to the dean only if you file a complaint in your name.')}</span>
          </label>
          <label className="field">
            <span>{t('Password')}</span>
            <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" required />
            <span className="hint">{t('At least 8 characters, with letters and numbers.')}</span>
          </label>
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? t('Creating…') : t('Create account')}</button>
          <p className="hint" style={{ textAlign: 'center', marginTop: 18 }}>
            {t('Already registered?')} <Link to="/login">{t('Log in')}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
