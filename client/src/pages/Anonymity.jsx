import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';

const SECTIONS = [
  { icon: '🚫', title: 'What is never stored', body: 'Feedback rows have no student column at all. A complaint stores only a hash of a random tracking code. No API returns an author, and no dashboard has a field to show one.' },
  { icon: '🕓', title: 'Timestamps are day-precise', body: 'Both feedback tables store the day, not the millisecond, so a submission record cannot be lined up against a feedback row to identify who wrote it.' },
  { icon: '👥', title: 'Small groups stay hidden', body: 'A lecturer sees averages and comments only after five responses exist. Below that, one student would be the whole average.' },
  { icon: '🖼️', title: 'Photos lose their metadata', body: 'Uploaded evidence is stripped of EXIF, GPS and camera data before it is stored, so a photo cannot reveal where or when it was taken.' },
  { icon: '🔐', title: 'Nothing to hide behind a login', body: 'Even an administrator with full database access sees ratings and anonymous complaints with no owner column to join on. A complaint filed under the student name is the one declared exception: the dean sees who filed it, and that link stays after the case is resolved.' },
];

export default function Anonymity() {
  const { t } = useI18n();
  return (
    <div className="page">
      <section className="hero" style={{ paddingBottom: 8 }}>
        <span className="eyebrow">🔒 {t('How anonymity works')}</span>
        <h1>{t('How VoiceBox keeps you anonymous')}</h1>
        <p>{t('Anonymity here is a property of the database, not a promise on a settings page. This page shows exactly what is stored and what can never be linked.')}</p>
      </section>

      <section className="grid cols-2" style={{ marginTop: 8 }}>
        {SECTIONS.map((s) => (
          <div className="card hoverable feature" key={s.title}>
            <div className="icon">{s.icon}</div>
            <div>
              <h4>{t(s.title)}</h4>
              <p>{t(s.body)}</p>
            </div>
          </div>
        ))}
      </section>

      <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
        <Link className="btn btn-primary" to="/">{t('Back to home')}</Link>
        <Link className="btn btn-ghost" to="/track">{t('Track a complaint')}</Link>
      </div>
    </div>
  );
}
