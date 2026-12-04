import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import StarRating from '../components/StarRating';
import { useToast } from '../components/Toast';
import { findIdentityHint } from '../identityHint';

const CATEGORIES = [
  ['overallStars', 'Overall rating'],
  ['speedStars', 'Explanation speed'],
  ['clarityStars', 'Clarity of the material'],
  ['interactionStars', 'Interaction & engagement'],
  ['organizationStars', 'Organization'],
];

const EMPTY_RATINGS = { overallStars: 0, speedStars: 0, clarityStars: 0, interactionStars: 0, organizationStars: 0 };

export default function FeedbackForm() {
  const { t } = useI18n();
  const toast = useToast();
  const [courses, setCourses] = useState([]);
  const [mine, setMine] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [lecturerId, setLecturerId] = useState('');
  const [ratings, setRatings] = useState(EMPTY_RATINGS);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/catalog/courses').then((r) => setCourses(r.data)).catch(() => {});
    api('/feedback/mine').then((r) => setMine(r.data)).catch(() => {});
  }, []);

  const course = useMemo(() => courses.find((c) => String(c.id) === String(courseId)), [courses, courseId]);
  const alreadySubmitted = useMemo(
    () => mine.some((m) => String(m.course_id) === String(courseId) && String(m.lecturer_id) === String(lecturerId)),
    [mine, courseId, lecturerId]
  );

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const missing = CATEGORIES.some(([k]) => !ratings[k]);
    if (missing) return setError(t('Please rate every category'));
    setBusy(true);
    try {
      const res = await api('/feedback', {
        method: 'POST',
        body: {
          courseId: Number(courseId),
          lecturerId: Number(lecturerId),
          semester: course.semester,
          ...ratings,
          comment: comment || null,
        },
      });
      setDone(true);
      toast.push(t('Thank you — feedback submitted anonymously'));
      if (res && res.warnings && res.warnings.includes('NAME_PHRASE')) {
        toast.push(t('Your text seems to introduce a name. If that is yours, the lecturer can read it.'));
      }
    } catch (err) {
      setError(err.message);
      toast.push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="page">
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div style={{ fontSize: 44 }}>✅</div>
          <h2>{t('Thank you — feedback submitted anonymously')}</h2>
          <p style={{ color: 'var(--muted)' }}>
            {t('Nothing in this submission can be traced back to you. The lecturer sees the rating, never the rater.')}
          </p>
          <button className="btn btn-primary" onClick={() => { setDone(false); setComment(''); setRatings(EMPTY_RATINGS); setCourseId(''); setLecturerId(''); }}>
            {t('Rate another course')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <h1 className="page-title">{t('Give feedback')}</h1>
      <p className="page-sub">{t('Your rating is stored without any link to your identity. You can rate each lecturer/course once per semester.')}</p>
      <form className="card" onSubmit={submit}>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="grid cols-2">
          <label className="field">
            <span>{t('Course')}</span>
            <select value={courseId} onChange={(e) => { setCourseId(e.target.value); setLecturerId(''); }} required>
              <option value="">{t('Choose a course…')}</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {c.name} ({c.semester})</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('Lecturer / TA')}</span>
            <select value={lecturerId} onChange={(e) => setLecturerId(e.target.value)} required disabled={!course}>
              <option value="">{t('Choose…')}</option>
              {course?.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        </div>
        {alreadySubmitted && (
          <div className="form-error">{t('You already submitted feedback for this course and lecturer this semester.')}</div>
        )}
        <div className="grid cols-2">
          {CATEGORIES.map(([key, label]) => (
            <StarRating key={key} label={t(label)} value={ratings[key]} onChange={(v) => setRatings((r) => ({ ...r, [key]: v }))} />
          ))}
        </div>
        <label className="field">
          <span>{t('Comment (optional)')}</span>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder={t('What went well? What should improve?')} />
          {findIdentityHint(comment) && (
            <span className="form-error" role="status">
              {findIdentityHint(comment) === 'identifier'
                ? t('This looks like an ID, email or phone number. It will be rejected: remove it to stay anonymous.')
                : t('Your text seems to introduce a name. Remove it if you want to stay anonymous.')}
            </span>
          )}
          <span className="hint">{t('Abusive language is rejected automatically. Never include your name.')}</span>
        </label>
        <button className="btn btn-primary" disabled={busy || alreadySubmitted}>{busy ? t('Submitting…') : t('Submit anonymously')}</button>
      </form>
    </div>
  );
}
