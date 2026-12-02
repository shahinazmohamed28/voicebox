import { useState } from 'react';
import { api } from '../api';

export default function TrackComplaint() {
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
      <h1 className="page-title">Track a complaint</h1>
      <p className="page-sub">Enter the tracking code you received when you filed the complaint. No login needed.</p>
      <form className="card" onSubmit={submit}>
        {error && <div className="form-error" role="alert">{error}</div>}
        <label className="field">
          <span>Tracking code</span>
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="VB-XXXXXXXX" required />
        </label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Check status'}</button>
      </form>

      {result && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3>{result.complaint.subject}</h3>
          <p>
            <span className={`badge ${result.complaint.status}`}>{result.complaint.status.replace('_', ' ')}</span>
            <span className="hint" style={{ marginLeft: 10 }}>Filed {new Date(result.complaint.created_at).toLocaleString()}</span>
          </p>
          <h3>Dean replies</h3>
          {result.responses.length === 0 && <div className="empty">No replies yet — check back later.</div>}
          {result.responses.map((r, i) => (
            <div className="comment" key={i}>
              {r.message}
              <div className="meta">
                Status set to <strong>{r.new_status.replace('_', ' ')}</strong> · {new Date(r.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
