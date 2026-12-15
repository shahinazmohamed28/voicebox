import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useToast } from '../components/Toast';
import Stars from '../components/Stars';
import { SkeletonPage, SkeletonRows } from '../components/Skeleton';
import { TIP_STYLE, TIP_LABEL_STYLE, TIP_ITEM_STYLE, CURSOR_STYLE, AXIS_TICK, GRID_STROKE, barGradient } from '../components/chartTheme';

const ISSUE_KEYS = {
  explanation_speed: 'Explanation speed',
  clarity: 'Clarity',
  interaction: 'Interaction',
  organization: 'Organization',
  grading: 'Grading',
};

/**
 * Complaints a student addressed to this member of staff instead of the dean.
 * Only complaints where the student picked this doctor appear here; the dean's
 * inbox and every other doctor's inbox are out of reach, and the reply lands on
 * the student's tracking page exactly like a dean's reply does.
 */
function ComplaintsToMe() {
  const { t, categoryLabel, statusLabel } = useI18n();
  const toast = useToast();
  const [inbox, setInbox] = useState({ data: [], total: 0, limit: 8 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState({ message: '', newStatus: 'under_review' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const params = new URLSearchParams({ page, limit: 8 });
    if (status) params.set('status', status);
    api(`/staff/complaints?${params}`).then(setInbox).catch(() => {});
  }, [page, status]);
  useEffect(load, [load]);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/staff/complaints/${selected.id}/respond`, { method: 'POST', body: reply });
      setSelected(null);
      setReply({ message: '', newStatus: 'under_review' });
      load();
      toast.push(t('Reply sent — the student sees it on the tracking page'));
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const pages = Math.max(1, Math.ceil(inbox.total / inbox.limit));

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <h3>{t('Complaints sent to me')}</h3>
      <p className="hint">{t('A student can send a complaint to you instead of the dean. Only you see the ones addressed to you.')}</p>
      <div className="filters">
        <label>{t('Status')}
          <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">{t('All')}</option>
            <option value="new">{t('New')}</option>
            <option value="under_review">{t('Under review')}</option>
            <option value="resolved">{t('Resolved')}</option>
          </select>
        </label>
      </div>
      {inbox.data.length === 0 && <div className="empty">{t('No complaints addressed to you.')}</div>}
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>{t('Subject')}</th><th>{t('Filed by')}</th><th>{t('Category')}</th><th>{t('Status')}</th><th>{t('Filed')}</th><th></th></tr></thead>
          <tbody>
            {inbox.data.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.subject}</strong></td>
                <td>
                  {c.is_anonymous
                    ? <span className="badge">{t('Anonymous 🔒')}</span>
                    : <span className="badge ok">{c.reporter_name || t('Named')}</span>}
                </td>
                <td>{categoryLabel(c.category)}</td>
                <td><span className={`badge ${c.status}`}>{statusLabel(c.status)}</span></td>
                <td>{new Date(c.created_at).toLocaleDateString()}</td>
                <td>
                  <button
                    className="btn btn-ghost"
                    onClick={() => {
                      setSelected(c);
                      setReply({ message: '', newStatus: c.status === 'new' ? 'under_review' : c.status });
                    }}
                  >
                    {t('Open')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← {t('Prev')}</button>
          <span>{t('Page {page} of {pages}', { page, pages })}</span>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{t('Next')} →</button>
        </div>
      )}

      {selected && (
        <div className="card" style={{ marginTop: 14, borderColor: 'var(--brand)', boxShadow: 'var(--ring)' }}>
          <h3>{selected.subject}</h3>
          {selected.is_anonymous ? (
            <p className="hint">{t('Anonymous 🔒 — no identity is stored for this complaint.')}</p>
          ) : (
            <div className="card" style={{ background: 'var(--surface-2, #f8f9fc)', margin: '0 0 12px' }}>
              <p style={{ margin: 0 }}>
                <b>{selected.reporter_name}</b> · {selected.reporter_email}
                {selected.reporter_university_id ? ` · ${t('University ID')}: ${selected.reporter_university_id}` : ''}
              </p>
              <p className="hint" style={{ margin: '4px 0 0' }}>{t('This student chose to file in their name.')}</p>
            </div>
          )}
          <p>{selected.body}</p>
          {selected.attachment_url && (
            <p><a href={selected.attachment_url} target="_blank" rel="noreferrer">{t('View attached evidence ↗')}</a></p>
          )}
          {selected.responses && selected.responses.length > 0 && (
            <>
              <h3>{t('Replies so far')}</h3>
              {selected.responses.map((r) => (
                <div className="comment" key={r.id}>
                  {r.message}
                  <div className="meta">{statusLabel(r.new_status)} · {new Date(r.created_at).toLocaleString()}</div>
                </div>
              ))}
            </>
          )}
          <form onSubmit={send}>
            <label className="field">
              <span>{t('Your reply (the student reads it via the tracking code)')}</span>
              <textarea value={reply.message} onChange={(e) => setReply((r) => ({ ...r, message: e.target.value }))} required />
            </label>
            <label className="field">
              <span>{t('Set status')}</span>
              <select value={reply.newStatus} onChange={(e) => setReply((r) => ({ ...r, newStatus: e.target.value }))}>
                <option value="under_review">{t('Under review')}</option>
                <option value="resolved">{t('Resolved')}</option>
              </select>
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary" disabled={busy}>{busy ? t('Sending…') : t('Send reply & notify student')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>{t('Close')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/** True on phone widths, where five category labels need to be angled to stay readable. */
function useNarrow(max = 640) {
  const [narrow, setNarrow] = useState(
    typeof window !== 'undefined' ? window.innerWidth <= max : false
  );
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth <= max);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [max]);
  return narrow;
}

function StatCard({ icon, variant, label, children }) {
  return (
    <div className="card stat-card hoverable">
      <div className="stat-head">
        <span className={`stat-icon${variant ? ` ${variant}` : ''}`}>{icon}</span>
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat">{children}</div>
    </div>
  );
}

/** Shown instead of results while the response count is below the anonymity threshold. */
function LockedPanel({ responses, minResponses, title }) {
  const { t } = useI18n();
  return (
    <div className="card lock-panel">
      <div className="lock-icon" aria-hidden="true">🔒</div>
      <h3>{t(title)}</h3>
      <p className="lock-copy">
        {t('You have')} <strong>{responses}</strong> {t('of')} <strong>{minResponses}</strong> {t('anonymous responses needed.')}{' '}
        {t('Showing averages or comments from a smaller group would make individual students identifiable, so VoiceBox keeps them hidden until the group is big enough.')}
      </p>
      <div className="lock-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, Math.round((responses / minResponses) * 100))}%` }} />
      </div>
    </div>
  );
}

export default function LecturerDashboard() {
  const narrow = useNarrow();
  const { t } = useI18n();
  const [stats, setStats] = useState(null);
  const [courses, setCourses] = useState([]);
  const [filters, setFilters] = useState({ courseId: '', semester: '' });
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/feedback/stats').then(setStats).catch((e) => setError(e.message));
    api('/catalog/courses').then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ page, limit: 8 });
    if (filters.courseId) params.set('courseId', filters.courseId);
    if (filters.semester) params.set('semester', filters.semester);
    api(`/feedback/received?${params}`).then(setFeedback).catch((e) => setError(e.message));
  }, [filters, page]);

  const categoryData = useMemo(() => (stats && !stats.locked ? [
    { name: t('Overall'), avg: Number(stats.byCategory.overall) || 0 },
    { name: t('Speed'), avg: Number(stats.byCategory.speed) || 0 },
    { name: t('Clarity'), avg: Number(stats.byCategory.clarity) || 0 },
    { name: t('Interaction'), avg: Number(stats.byCategory.interaction) || 0 },
    { name: t('Organization'), avg: Number(stats.byCategory.organization) || 0 },
  ] : []), [stats, t]);

  const semesters = useMemo(() => [...new Set(courses.map((c) => c.semester))], [courses]);
  const pages = feedback ? Math.max(1, Math.ceil(feedback.total / feedback.limit)) : 1;

  return (
    <div className="page">
      <h1 className="page-title">{t('My feedback dashboard')}</h1>
      <p className="page-sub">{t('Anonymous ratings from your students. You can never see who wrote what — that is the point.')}</p>
      {error && <div className="form-error">{error}</div>}
      <ComplaintsToMe />
      {!stats ? (
        <SkeletonPage />
      ) : stats.locked ? (
        <LockedPanel
          responses={stats.responses}
          minResponses={stats.minResponses}
          title="Results unlock at five responses"
        />
      ) : (
        <>
          <div className="grid cols-4">
            <StatCard icon="🗳️" label={t('Responses')}>{stats.byCategory.responses}</StatCard>
            <StatCard icon="⭐" variant="v2" label={t('Overall average')}>
              {stats.byCategory.overall ?? '—'}<small style={{ fontSize: 16, color: 'var(--muted)', fontFamily: 'var(--font-body)' }}>/5</small>
            </StatCard>
            <StatCard icon="📚" variant="v3" label={t('Courses rated')}>{stats.byCourse.length}</StatCard>
            <StatCard icon="🔎" variant="v4" label={t('Top mentioned issue')}>
              <span style={{ fontSize: 19 }}>
                {stats.topIssues[0] ? t(ISSUE_KEYS[stats.topIssues[0].keyword] || stats.topIssues[0].keyword) : '—'}
              </span>
            </StatCard>
          </div>

          <div className="grid cols-2" style={{ marginTop: 18 }}>
            <div className="card">
              <h3>{t('Average per category')}</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={categoryData}>
                  {barGradient('barGrad')}
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="name" tick={{ ...AXIS_TICK, fontSize: narrow ? 10 : 11 }} axisLine={false} tickLine={false} interval={0} angle={narrow ? -35 : 0} textAnchor={narrow ? 'end' : 'middle'} height={narrow ? 62 : 30} />
                  <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} cursor={CURSOR_STYLE} />
                  <Bar dataKey="avg" fill="url(#barGrad)" radius={[8, 8, 0, 0]} name={t('Average')} maxBarSize={52} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3>{t('Semester-over-semester trend')}</h3>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={stats.bySemester}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="semester" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} />
                  <Legend />
                  <Line type="monotone" dataKey="overall" stroke="#06b6d4" strokeWidth={3} dot={{ r: 4, fill: '#06b6d4', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} name={t('Overall average')} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid cols-2" style={{ marginTop: 18 }}>
            <div className="card">
              <h3>{t('Per course')}</h3>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>{t('Course')}</th><th>{t('Average')}</th><th>{t('Responses')}</th></tr></thead>
                  <tbody>
                    {stats.byCourse.map((c) => (
                      <tr key={c.code}>
                        <td><strong>{c.code}</strong> — {c.name}</td>
                        <td><Stars value={c.overall} /> {c.overall}</td>
                        <td>{c.responses}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <h3>{t('Most-mentioned issues (auto summary)')}</h3>
              {stats.topIssues.length === 0 && <div className="empty">{t('The weekly job has not computed summaries yet.')}</div>}
              {stats.topIssues.map((i) => (
                <div className="comment" key={i.keyword} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{t(ISSUE_KEYS[i.keyword] || i.keyword)}</strong>
                  <span className="badge under_review">{i.mentions} {t('mention(s)')}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ marginTop: 18 }}>
            <h3>{t('Comments')}</h3>
            <div className="filters">
              <label>{t('Course')}
                <select value={filters.courseId} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, courseId: e.target.value })); }}>
                  <option value="">{t('All courses')}</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                </select>
              </label>
              <label>{t('Semester')}
                <select value={filters.semester} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, semester: e.target.value })); }}>
                  <option value="">{t('All semesters')}</option>
                  {semesters.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>
            {!feedback && <SkeletonRows />}
            {feedback?.locked && (
              <div className="empty">
                🔒 {t('This view has')} {feedback.total} {feedback.total === 1 ? t('response') : t('responses')} — {t('comments unlock at')} {feedback.minResponses}.
              </div>
            )}
            {feedback && !feedback.locked && feedback.data.length === 0 && <div className="empty">{t('No feedback matches these filters yet.')}</div>}
            {feedback && !feedback.locked && feedback.data.map((f) => (
              <div className="comment" key={f.id}>
                <Stars value={f.overall_stars} /> <strong>{f.course_code}</strong> · {f.semester}
                {f.comment && f.comment_sentiment && (
                  <span
                    className={`badge ${f.comment_sentiment === 'positive' ? 'resolved' : 'negative'}`}
                    style={{ marginInlineStart: 8 }}
                    title={t('Automatic label from the comment text only. It can be wrong, and no label means not sure.')}
                  >
                    {f.comment_sentiment === 'positive' ? t('Positive comment') : t('Negative comment')}
                  </span>
                )}
                {f.comment && <div style={{ marginTop: 6 }}>{f.comment}</div>}
                <div className="meta">
                  {t('Explanation speed')} {f.speed_stars} · {t('Clarity of the material')} {f.clarity_stars} · {t('Interaction & engagement')} {f.interaction_stars} · {t('Organization')} {f.organization_stars}
                </div>
              </div>
            ))}
            <div className="pager">
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← {t('Prev')}</button>
              <span>{t('Page {page} of {pages}', { page, pages })}</span>
              <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{t('Next')} →</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
