import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { LogoMark } from '../components/Layout';

export default function Landing() {
  const { user } = useAuth();
  const { t } = useI18n();
  const workspace = user
    ? (user.role === 'student' ? '/feedback' : user.role === 'lecturer' ? '/dashboard' : user.role === 'dean' ? '/dean' : '/admin')
    : null;

  return (
    <div className="page">
      <section className="hero">
        <span className="eyebrow">{t('🎓 Built for universities · anonymous by default')}</span>
        <h1>
          {t('Your voice matters.')} <span className="grad">{t('Your identity stays hidden.')}</span>
        </h1>
        <p>
          {t('VoiceBox gives students a safe, structured way to rate their lecturers and report serious issues to the dean. Anonymity is built into the database: feedback and anonymous complaints carry no student reference at all, and a named complaint is a deliberate, warned-about exception.')}
        </p>
        <div className="actions">
          {user ? (
            <Link className="btn btn-primary btn-lg" to={workspace}>{t('Open your workspace')}</Link>
          ) : (
            <>
              <Link className="btn btn-primary btn-lg" to="/register">{t('Create an account')}</Link>
              <Link className="btn btn-ghost btn-lg" to="/login">{t('Log in')}</Link>
            </>
          )}
          <Link className="btn btn-ghost btn-lg" to="/track">{t('Track a complaint')}</Link>
        </div>
        <div className="hero-stats">
          <div className="hs"><b>{t('5 roles')}</b><span>{t('student · lecturer · TA · dean · admin')}</span></div>
          <div className="hs"><b>{t('Anonymous by default')}</b><span>{t('feedback rows carry no student reference')}</span></div>
          <div className="hs"><b>{t('Live replies')}</b><span>{t('real-time dean notifications')}</span></div>
        </div>
      </section>

      <div className="section-head">
        <h2>{t('How it works')}</h2>
        <p>{t('Three steps between a student and a better classroom — and nobody ever learns who spoke.')}</p>
      </div>
      <section className="grid cols-3 steps">
        <div className="card hoverable step">
          <h4>{t('Rate a course')}</h4>
          <p>{t('Students score lecturers on clarity, speed, interaction and organization — once per course, per semester.')}</p>
        </div>
        <div className="card hoverable step">
          <h4>{t('Lecturers improve')}</h4>
          <p>{t('Dashboards turn hundreds of anonymous ratings into trends, category averages and the issues mentioned most.')}</p>
        </div>
        <div className="card hoverable step">
          <h4>{t('Deans act')}</h4>
          <p>{t('Serious issues reach the dean privately. A random tracking code keeps the conversation two-way, still anonymous.')}</p>
        </div>
      </section>

      <div className="section-head">
        <h2>{t('Why VoiceBox is different')}</h2>
        <p>{t('Anonymity is not a promise in a settings page — it is how the database is designed.')}</p>
      </div>
      <section className="grid cols-3 features">
        <div className="card hoverable feature">
          <div className="icon">🔒</div>
          <div>
            <h4>{t('Anonymous by design')}</h4>
            <p>{t('Feedback is always anonymous. A complaint is anonymous unless you choose to file it in your name — and then only the dean sees who you are.')}</p>
          </div>
        </div>
        <div className="card hoverable feature">
          <div className="icon">📊</div>
          <div>
            <h4>{t('Dashboards that teach')}</h4>
            <p>{t('Lecturers see category averages, semester-over-semester trends and the issues mentioned most.')}</p>
          </div>
        </div>
        <div className="card hoverable feature">
          <div className="icon">✉️</div>
          <div>
            <h4>{t('Two-way, still anonymous')}</h4>
            <p>{t("A random tracking code lets you follow your complaint and read the dean's replies — no identity needed.")}</p>
          </div>
        </div>
      </section>

      <section className="cta-banner">
        <h2>{t('Ready to be heard?')}</h2>
        <p>{t('Your feedback shapes next semester — and your name stays out of it.')}</p>
        {user ? (
          <Link className="btn btn-primary btn-lg" to={workspace}>{t('Open your workspace')}</Link>
        ) : (
          <Link className="btn btn-primary btn-lg" to="/register">{t('Get started free')}</Link>
        )}
        <div style={{ marginTop: 14 }}>
          <Link className="btn btn-ghost" to="/how-anonymity-works">{t('Read how anonymity works')}</Link>
        </div>
      </section>

      <footer className="footer">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <LogoMark size={26} /> <strong style={{ color: 'var(--ink)' }}>VoiceBox</strong>
        </span>
        <span>{t('Anonymous academic feedback & complaints')}</span>
        <Link to="/how-anonymity-works" className="footer-link">{t('How anonymity works')}</Link>
      </footer>
    </div>
  );
}
