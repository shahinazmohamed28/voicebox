import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { LogoMark } from '../components/Layout';

export default function Landing() {
  const { user } = useAuth();
  const workspace = user
    ? (user.role === 'student' ? '/feedback' : user.role === 'lecturer' ? '/dashboard' : user.role === 'dean' ? '/dean' : '/admin')
    : null;

  return (
    <div className="page">
      <section className="hero">
        <span className="eyebrow">🎓 Built for universities · anonymous by design</span>
        <h1>
          Your voice matters. <span className="grad">Your identity stays hidden.</span>
        </h1>
        <p>
          VoiceBox gives students a safe, structured way to rate their lecturers and report serious
          issues to the dean — with complete anonymity, guaranteed by design.
        </p>
        <div className="actions">
          {user ? (
            <Link className="btn btn-primary btn-lg" to={workspace}>Open your workspace</Link>
          ) : (
            <>
              <Link className="btn btn-primary btn-lg" to="/register">Create an account</Link>
              <Link className="btn btn-ghost btn-lg" to="/login">Log in</Link>
            </>
          )}
          <Link className="btn btn-ghost btn-lg" to="/track">Track a complaint</Link>
        </div>
        <div className="hero-stats">
          <div className="hs"><b>4 roles</b><span>student · lecturer · dean · admin</span></div>
          <div className="hs"><b>100% anonymous</b><span>no student data stored with feedback</span></div>
          <div className="hs"><b>Live replies</b><span>real-time dean notifications</span></div>
        </div>
      </section>

      <div className="section-head">
        <h2>How it works</h2>
        <p>Three steps between a student and a better classroom — and nobody ever learns who spoke.</p>
      </div>
      <section className="grid cols-3 steps">
        <div className="card hoverable step">
          <h4>Rate a course</h4>
          <p>Students score lecturers on clarity, speed, interaction and organization — once per course, per semester.</p>
        </div>
        <div className="card hoverable step">
          <h4>Lecturers improve</h4>
          <p>Dashboards turn hundreds of anonymous ratings into trends, category averages and the issues mentioned most.</p>
        </div>
        <div className="card hoverable step">
          <h4>Deans act</h4>
          <p>Serious issues reach the dean privately. A random tracking code keeps the conversation two-way, still anonymous.</p>
        </div>
      </section>

      <div className="section-head">
        <h2>Why VoiceBox is different</h2>
        <p>Anonymity is not a promise in a settings page — it is how the database is designed.</p>
      </div>
      <section className="grid cols-3 features">
        <div className="card hoverable feature">
          <div className="icon">🔒</div>
          <div>
            <h4>Anonymous by design</h4>
            <p>Feedback and complaint rows contain no student reference at all — not even the admin can see who wrote what.</p>
          </div>
        </div>
        <div className="card hoverable feature">
          <div className="icon">📊</div>
          <div>
            <h4>Dashboards that teach</h4>
            <p>Lecturers see category averages, semester-over-semester trends and the issues mentioned most.</p>
          </div>
        </div>
        <div className="card hoverable feature">
          <div className="icon">✉️</div>
          <div>
            <h4>Two-way, still anonymous</h4>
            <p>A random tracking code lets you follow your complaint and read the dean's replies — no identity needed.</p>
          </div>
        </div>
      </section>

      <section className="cta-banner">
        <h2>Ready to be heard?</h2>
        <p>Your feedback shapes next semester — and your name stays out of it.</p>
        {user ? (
          <Link className="btn btn-primary btn-lg" to={workspace}>Open your workspace</Link>
        ) : (
          <Link className="btn btn-primary btn-lg" to="/register">Get started free</Link>
        )}
      </section>

      <footer className="footer">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <LogoMark size={26} /> <strong style={{ color: 'var(--ink)' }}>VoiceBox</strong>
        </span>
        <span>Anonymous academic feedback &amp; complaints · graduation capstone project</span>
      </footer>
    </div>
  );
}
