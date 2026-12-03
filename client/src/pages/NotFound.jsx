import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="page" style={{ maxWidth: 620 }}>
      <div className="card" style={{ textAlign: 'center', padding: '56px 28px' }}>
        <div style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.04em' }} className="grad">404</div>
        <h1 className="page-title" style={{ marginTop: 8 }}>{t('Page not found')}</h1>
        <p className="page-sub">{t('The page you are looking for does not exist or was moved.')}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
          <Link className="btn btn-primary" to="/">{t('Go to the homepage')}</Link>
          <Link className="btn btn-ghost" to="/track">{t('Track a complaint')}</Link>
        </div>
      </div>
    </div>
  );
}
