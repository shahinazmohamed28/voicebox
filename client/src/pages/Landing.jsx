import { Link } from 'react-router-dom';
import { useAuth } from '../auth';

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="page">
      <section className="hero">
        <h1>Your voice matters. Your identity stays hidden.</h1>
        <p>
          VoiceBox gives students a safe, structured way to rate their lecturers and report serious
          issues to the dean — with complete anonymity, guaranteed by design.
        </p>
        <div className="actions">
          {user ? (
            <Link className="btn btn-primary btn-lg" to={user.role === 'student' ? '/feedback' : user.role === 'lecturer' ? '/dashboard' : user.role === 'dean' ? '/dean' : '/admin'}>
              Open your workspace
            </Link>
          ) : (
            <>
              <Link className="btn btn-primary btn-lg" to="/register">Create an account</Link>
              <Link className="btn btn-ghost btn-lg" to="/login">Log in</Link>
            </>
          )}
          <Link className="btn btn-ghost btn-lg" to="/track">Track a complaint</Link>
        </div>
      </section>

      <section className="grid cols-3 features">
        <div className="card feature">
          <div className="icon">🔒</div>
          <div>
            <h4>Anonymous by design</h4>
            <p>Feedback and complaint rows contain no student reference at all — not even the admin can see who wrote what.</p>
          </div>
        </div>
        <div className="card feature">
          <div className="icon">📊</div>
          <div>
            <h4>Dashboards that teach</h4>
            <p>Lecturers see category averages, semester-over-semester trends and the issues mentioned most.</p>
          </div>
        </div>
        <div className="card feature">
          <div className="icon">✉️</div>
          <div>
            <h4>Two-way, still anonymous</h4>
            <p>A random tracking code lets you follow your complaint and read the dean's replies — no identity needed.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
