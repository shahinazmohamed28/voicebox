import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { LogoMark } from '../components/Layout';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'student' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.name.trim().length < 2) return setError('Please enter your full name');
    if (form.password.length < 8 || !/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      return setError('Password must be 8+ characters with letters and numbers');
    }
    setBusy(true);
    try {
      const user = await register(form.name, form.email, form.password, form.role);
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
            <h2>Join your campus on VoiceBox.</h2>
            <p>Students and lecturers can self-register. Dean and admin accounts are created by admins.</p>
          </div>
          <ul className="auth-points">
            <li><span className="tick">✓</span><div><b>Rate your courses</b><span>Once per course, per semester — always anonymous.</span></div></li>
            <li><span className="tick">✓</span><div><b>Report serious issues</b><span>Complaints reach the dean, never your lecturer.</span></div></li>
            <li><span className="tick">✓</span><div><b>Lecturers grow</b><span>Clear dashboards, zero exposure of students.</span></div></li>
          </ul>
        </aside>
        <form className="auth-form" onSubmit={submit}>
          <h1>Create your account</h1>
          <p className="sub">It takes less than a minute.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field">
            <span>Full name</span>
            <input type="text" value={form.name} onChange={set('name')} required />
          </label>
          <label className="field">
            <span>Email</span>
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" required />
            <span className="hint">At least 8 characters, with letters and numbers.</span>
          </label>
          <label className="field">
            <span>I am a</span>
            <select value={form.role} onChange={set('role')}>
              <option value="student">Student</option>
              <option value="lecturer">Lecturer / TA</option>
            </select>
          </label>
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
          <p className="hint" style={{ textAlign: 'center', marginTop: 18 }}>
            Already registered? <Link to="/login">Log in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
