import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useToast } from '../components/Toast';
import { findIdentityHint } from '../identityHint';

const CATEGORY_KEYS = ['inappropriate_conduct', 'grading_unfairness', 'discrimination', 'other'];

export default function MyComplaints() {
  const { t, categoryLabel, statusLabel } = useI18n();
  const toast = useToast();
  const [courses, setCourses] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ category: 'grading_unfairness', subject: '', body: '', courseId: '', lecturerId: '', recipientId: '' });
  const [anonymous, setAnonymous] = useState(true);
  // Who receives the complaint: the dean's inbox or one doctor's dashboard.
  const [recipient, setRecipient] = useState('dean');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  // Who the complaint in `code` was addressed to, so the confirmation card names
  // the right reader: the dean's inbox or that doctor's dashboard.
  const [sentTo, setSentTo] = useState('dean');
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
    if (recipient === 'lecturer' && !form.recipientId) return setError(t('Choose the doctor this complaint is for'));
    if (!anonymous) {
      const confirmText = recipient === 'lecturer'
        ? t('Your name, email and university ID will be shown to the doctor this complaint is sent to and cannot be taken back. Send it in your name?')
        : t('Your name, email and university ID will be shown to the dean and cannot be taken back. Send it in your name?');
      if (!window.confirm(confirmText)) return undefined;
    }
    setBusy(true);
    try {
      const data = new FormData();
      // A complaint sent to a doctor is about that doctor unless the student picked another one.
      const payload = recipient === 'lecturer'
        ? { ...form, lecturerId: form.lecturerId || form.recipientId }
        : form;
      Object.entries(payload).forEach(([k, v]) => v && data.append(k, v));
      data.append('recipient', recipient);
      data.append('anonymous', String(anonymous));
      if (file) data.append('evidence', file);
      const res = await api('/complaints', { method: 'POST', formData: data });
      setCode(res.trackingCode);
      setSentTo(recipient);
      setAnonymous(true);
      setForm({ category: 'grading_unfairness', subject: '', body: '', courseId: '', lecturerId: '', recipientId: '' });
      setRecipient('dean');
      setFile(null);
      load();
      toast.push(t('✅ Complaint submitted — save this code'));
      if (anonymous && res.warnings && res.warnings.includes('NAME_PHRASE')) {
        toast.push(t('Your text seems to introduce a name. If that is yours, the dean can read it.'));
      }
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
      <p className="page-sub">{t('Complaints go to the dean, or to the doctor you choose. Save the tracking code — it is the only way to follow the case.')}</p>

      {code && (
        <div className="card" style={{ marginBottom: 22, borderColor: 'var(--ok)' }}>
          <h3>{t('✅ Complaint submitted — save this code')}</h3>
          <p style={{ color: 'var(--muted)', margin: '0 0 6px' }}>
            {sentTo === 'lecturer'
              ? t("It is shown once and stored only as a hash. Use it on the tracking page to read the doctor's replies.")
              : t("It is shown once and stored only as a hash. Use it on the tracking page to read the dean's replies.")}
          </p>
          <div className="tracking-code">{code}</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => navigator.clipboard && navigator.clipboard.writeText(code)}
            >
              {t('Copy the code')}
            </button>
            <Link className="btn btn-ghost" to="/track">{t('Track it now')}</Link>
          </div>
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
            <span>{t('Who should receive it?')}</span>
            <div className="segmented" role="group" aria-label={t('Who should receive it?')}>
              <button
                type="button"
                className={recipient === 'dean' ? 'active' : ''}
                aria-pressed={recipient === 'dean'}
                onClick={() => { setRecipient('dean'); setForm((f) => ({ ...f, recipientId: '' })); }}
              >
                {t('The dean 🎓')}
              </button>
              <button
                type="button"
                className={recipient === 'lecturer' ? 'active' : ''}
                aria-pressed={recipient === 'lecturer'}
                onClick={() => setRecipient('lecturer')}
              >
                {t('A doctor 👨‍🏫')}
              </button>
            </div>
            {recipient === 'lecturer' && (
              course ? (
                <select value={form.recipientId} onChange={set('recipientId')} required>
                  <option value="">{t('Choose the doctor')}</option>
                  {course.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              ) : (
                <span className="hint">{t('Pick the related course below first, then choose the doctor it goes to.')}</span>
              )
            )}
            <span className="hint">
              {recipient === 'dean'
                ? t('The dean reads it in the complaints inbox.')
                : t('Only that doctor sees it, in their own dashboard. The dean does not.')}
            </span>
          </label>
          <label className="field">
            <span>{t('Who sees your name?')}</span>
            <div className="segmented" role="group" aria-label={t('Who sees your name?')}>
              <button
                type="button"
                className={anonymous ? 'active' : ''}
                aria-pressed={anonymous}
                onClick={() => setAnonymous(true)}
              >
                {t('Anonymous 🔒')}
              </button>
              <button
                type="button"
                className={!anonymous ? 'active' : ''}
                aria-pressed={!anonymous}
                onClick={() => setAnonymous(false)}
              >
                {t('In my name 🙋')}
              </button>
            </div>
            <span className="hint">
              {anonymous
                ? t('Nothing ties this complaint to you. Keep the tracking code to follow it.')
                : recipient === 'lecturer'
                  ? t('The doctor this complaint is sent to will see your name, email and university ID. The dean will not.')
                  : t('The dean will see your name, email and university ID. The doctor this complaint is about never does.')}
            </span>
          </label>
          <label className="field">
            <span>{t('What happened?')}</span>
            <textarea value={form.body} onChange={set('body')} maxLength={4000} required />
            {anonymous && findIdentityHint(`${form.subject}\n${form.body}`) && (
              <span className="form-error" role="status">
                {findIdentityHint(`${form.subject}\n${form.body}`) === 'identifier'
                  ? t('This looks like an ID, email or phone number. It will be rejected: remove it to stay anonymous.')
                  : t('Your text seems to introduce a name. Remove it if you want to stay anonymous.')}
              </span>
            )}
            <span className="hint">
              {anonymous
                ? recipient === 'lecturer'
                  ? t('Do not write your name — the doctor never sees who filed it.')
                  : t('Do not write your name — the dean never sees who filed it.')
                : recipient === 'lecturer'
                  ? t('You chose to file this in your name, so the doctor can follow up with you.')
                  : t('You chose to file this in your name, so the dean can follow up with you.')}
            </span>
          </label>
          <div className="grid cols-2">
            <label className="field">
              <span>{t('Related course (optional)')}</span>
              <select value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value, lecturerId: '', recipientId: '' }))}>
                <option value="">—</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </label>
            {recipient === 'dean' && (
              <label className="field">
                <span>{t('Related lecturer (optional)')}</span>
                <select value={form.lecturerId} onChange={set('lecturerId')} disabled={!course}>
                  <option value="">—</option>
                  {course?.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <label className="field">
            <span>{t('Evidence (optional, image or PDF)')}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
            <div className="evidence-file-picker">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={(event) => {
                  const input = event.currentTarget.closest('label').querySelector('input[type="file"]');
                  if (!input) return;
                  input.value = '';
                  input.click();
                }}
              >
                {t('Choose file')}
              </button>
              <span className="hint evidence-file-name" dir="auto">
                {file ? file.name : t('No file selected')}
              </span>
              {file && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={(event) => {
                    const input = event.currentTarget.closest('label').querySelector('input[type="file"]');
                    if (input) input.value = '';
                    setFile(null);
                  }}
                >
                  {t('Remove file')}
                </button>
              )}
            </div>
          </label>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? t('Submitting…') : recipient === 'lecturer' ? t('Send to the doctor') : t('Submit to the dean')}
          </button>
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
          <p className="hint">{t('Anonymous complaints are not listed here — only the code links them to anyone.')}</p>
        </div>
      </div>
    </div>
  );
}
