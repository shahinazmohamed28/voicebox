import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { LogoMark } from '../components/Layout';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.includes('@')) return setError('Please enter a valid email address');
    if (password.length < 8) return setError('Password must be at least 8 characters');
    setBusy(true);
    try {
      const user = await login(email, password);
      navigate(user.role === 'student' ? '/feedback' : user.role === 'lecturer' ? '/dashboard' : user.role === 'dean' ? '/dean' : '/admin');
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
            <h2>Honest feedback needs a safe place.</h2>
            <p>VoiceBox keeps every rating and complaint anonymous — by design, not by promise.</p>
          </div>
          <ul className="auth-points">
            <li><span className="tick">✓</span><div><b>Anonymous by design</b><span>No student reference is ever stored with feedback.</span></div></li>
            <li><span className="tick">✓</span><div><b>Track complaints privately</b><span>Follow the dean's replies with a random code.</span></div></li>
            <li><span className="tick">✓</span><div><b>Data that improves teaching</b><span>Lecturers get trends, never names.</span></div></li>
          </ul>
        </aside>
        <form className="auth-form" onSubmit={submit}>
          <h1>Welcome back</h1>
          <p className="sub">Log in to your VoiceBox account.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
          <p className="hint" style={{ textAlign: 'center', marginTop: 18 }}>
            New here? <Link to="/register">Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
