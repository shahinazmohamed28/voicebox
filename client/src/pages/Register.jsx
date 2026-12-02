import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';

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
      <form className="card auth-card" onSubmit={submit}>
        <h1>Create your account</h1>
        <p className="sub">Students and lecturers can self-register. Dean and admin accounts are created by admins.</p>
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
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p className="hint" style={{ textAlign: 'center', marginTop: 16 }}>
          Already registered? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  );
}
