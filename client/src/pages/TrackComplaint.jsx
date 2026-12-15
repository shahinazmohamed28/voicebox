import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';

export default function TrackComplaint() {
  const { t, statusLabel } = useI18n();
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const res = await api(`/complaints/track/${encodeURIComponent(code.trim())}`);
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page" style={{ maxWidth: 680 }}>
      <h1 className="page-title">{t('Track a complaint')}</h1>
      <p className="page-sub">{t('Enter the tracking code you received when you filed the complaint. No login needed.')}</p>
      <form className="card" onSubmit={submit}>
        {error && <div className="form-error" role="alert">{error}</div>}
        <label className="field">
          <span>{t('Tracking code')}</span>
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="VB-XXXXXXXX" required />
        </label>
        <button className="btn btn-primary" disabled={busy}>{busy ? t('Checking…') : t('Check status')}</button>
      </form>

      {result && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3>{result.complaint.subject}</h3>
          <p>
            <span className={`badge ${result.complaint.status}`}>{statusLabel(result.complaint.status)}</span>
            <span className="hint" style={{ marginInlineStart: 10 }}>{t('Filed')} {new Date(result.complaint.created_at).toLocaleString()}</span>
          </p>
          <p className="hint">
            {result.complaint.recipient_type === 'lecturer'
              ? `${t('Sent to')} ${result.complaint.recipient_name || t('the doctor you chose')}`
              : t('Sent to the dean')}
          </p>
          <h3>{t('Replies')}</h3>
          {result.responses.length === 0 && <div className="empty">{t('No replies yet — check back later.')}</div>}
          {result.responses.map((r, i) => (
            <div className="comment" key={i}>
              {r.message}
              <div className="meta">
                {t('Status set to')} <strong>{statusLabel(r.new_status)}</strong> · {new Date(r.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
