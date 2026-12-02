import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const CATEGORY_LABELS = {
  inappropriate_conduct: 'Inappropriate conduct',
  grading_unfairness: 'Grading unfairness',
  discrimination: 'Discrimination',
  other: 'Other',
};

export default function MyComplaints() {
  const [courses, setCourses] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ category: 'grading_unfairness', subject: '', body: '', courseId: '', lecturerId: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api('/complaints/mine').then((r) => setList(r.data)).catch(() => {});
  useEffect(() => {
    load();
    api('/catalog/courses').then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  const course = courses.find((c) => String(c.id) === String(form.courseId));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.subject.trim().length < 4) return setError('Subject is too short');
    if (form.body.trim().length < 10) return setError('Please describe the issue in at least 10 characters');
    setBusy(true);
    try {
      const data = new FormData();
      Object.entries(form).forEach(([k, v]) => v && data.append(k, v));
      if (file) data.append('evidence', file);
      const res = await api('/complaints', { method: 'POST', formData: data });
      setCode(res.trackingCode);
      setForm({ category: 'grading_unfairness', subject: '', body: '', courseId: '', lecturerId: '' });
      setFile(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <h1 className="page-title">My complaints</h1>
      <p className="page-sub">Complaints go to the dean only. Save the tracking code — it is the only way to follow the case.</p>

      {code && (
        <div className="card" style={{ marginBottom: 22, borderColor: 'var(--ok)' }}>
          <h3>✅ Complaint submitted — save this code</h3>
          <p style={{ color: 'var(--muted)', margin: '0 0 6px' }}>It is shown once and stored only as a hash. Use it on the tracking page to read the dean's replies.</p>
          <div className="tracking-code">{code}</div>
          <Link className="btn btn-ghost" to="/track">Track it now</Link>
        </div>
      )}

      <div className="grid cols-2">
        <form className="card" onSubmit={submit}>
          <h3>File a new complaint</h3>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field">
            <span>Category</span>
            <select value={form.category} onChange={set('category')}>
              {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Subject</span>
            <input type="text" value={form.subject} onChange={set('subject')} maxLength={140} required />
          </label>
          <label className="field">
            <span>What happened?</span>
            <textarea value={form.body} onChange={set('body')} maxLength={4000} required />
            <span className="hint">Do not write your name — the dean never sees who filed it.</span>
          </label>
          <div className="grid cols-2">
            <label className="field">
              <span>Related course (optional)</span>
              <select value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value, lecturerId: '' }))}>
                <option value="">—</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Related lecturer (optional)</span>
              <select value={form.lecturerId} onChange={set('lecturerId')} disabled={!course}>
                <option value="">—</option>
                {course?.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Evidence (optional, image or PDF)</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit to the dean'}</button>
        </form>

        <div className="card">
          <h3>History</h3>
          {list.length === 0 && <div className="empty">No complaints yet</div>}
          <div className="table-wrap">
            <table className="data">
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.subject}</strong>
                      <div className="hint">{CATEGORY_LABELS[c.category]} · {new Date(c.created_at).toLocaleDateString()}</div>
                    </td>
                    <td><span className={`badge ${c.status}`}>{c.status.replace('_', ' ')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Open <Link to="/track">Track a complaint</Link> with your code to read replies.</p>
        </div>
      </div>
    </div>
  );
}
