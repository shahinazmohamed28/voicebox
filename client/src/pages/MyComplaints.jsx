import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useToast } from '../components/Toast';

const CATEGORY_KEYS = ['inappropriate_conduct', 'grading_unfairness', 'discrimination', 'other'];

export default function MyComplaints() {
  const { t, categoryLabel, statusLabel } = useI18n();
  const toast = useToast();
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
    if (form.subject.trim().length < 4) return setError(t('Subject is too short'));
    if (form.body.trim().length < 10) return setError(t('Please describe the issue in at least 10 characters'));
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
      toast.push(t('✅ Complaint submitted — save this code'));
    } catch (err) {
      setError(err.message);
      toast.push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <h1 className="page-title">{t('My complaints')}</h1>
      <p className="page-sub">{t('Complaints go to the dean only. Save the tracking code — it is the only way to follow the case.')}</p>

      {code && (
        <div className="card" style={{ marginBottom: 22, borderColor: 'var(--ok)' }}>
          <h3>{t('✅ Complaint submitted — save this code')}</h3>
          <p style={{ color: 'var(--muted)', margin: '0 0 6px' }}>{t("It is shown once and stored only as a hash. Use it on the tracking page to read the dean's replies.")}</p>
          <div className="tracking-code">{code}</div>
          <Link className="btn btn-ghost" to="/track">{t('Track it now')}</Link>
        </div>
      )}

      <div className="grid cols-2">
        <form className="card" onSubmit={submit}>
          <h3>{t('File a new complaint')}</h3>
          {error && <div className="form-error" role="alert">{error}</div>}
          <label className="field">
            <span>{t('Category')}</span>
            <select value={form.category} onChange={set('category')}>
              {CATEGORY_KEYS.map((v) => <option key={v} value={v}>{categoryLabel(v)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{t('Subject')}</span>
            <input type="text" value={form.subject} onChange={set('subject')} maxLength={140} required />
          </label>
          <label className="field">
            <span>{t('What happened?')}</span>
            <textarea value={form.body} onChange={set('body')} maxLength={4000} required />
            <span className="hint">{t('Do not write your name — the dean never sees who filed it.')}</span>
          </label>
          <div className="grid cols-2">
            <label className="field">
              <span>{t('Related course (optional)')}</span>
              <select value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value, lecturerId: '' }))}>
                <option value="">—</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('Related lecturer (optional)')}</span>
              <select value={form.lecturerId} onChange={set('lecturerId')} disabled={!course}>
                <option value="">—</option>
                {course?.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            <span>{t('Evidence (optional, image or PDF)')}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
          <button className="btn btn-primary" disabled={busy}>{busy ? t('Submitting…') : t('Submit to the dean')}</button>
        </form>

        <div className="card">
          <h3>{t('History')}</h3>
          {list.length === 0 && <div className="empty">{t('No complaints yet')}</div>}
          <div className="table-wrap">
            <table className="data">
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.subject}</strong>
                      <div className="hint">{categoryLabel(c.category)} · {new Date(c.created_at).toLocaleDateString()}</div>
                    </td>
                    <td><span className={`badge ${c.status}`}>{statusLabel(c.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">{t('Open')} <Link to="/track">{t('Track a complaint')}</Link> {t('with your code to read replies.')}</p>
        </div>
      </div>
    </div>
  );
}
