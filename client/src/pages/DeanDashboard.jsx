import { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useToast } from '../components/Toast';
import { SkeletonPage } from '../components/Skeleton';
import { TIP_STYLE, TIP_LABEL_STYLE, TIP_ITEM_STYLE, CURSOR_STYLE, AXIS_TICK, GRID_STROKE, barGradient } from '../components/chartTheme';

const CATEGORY_KEYS = ['inappropriate_conduct', 'grading_unfairness', 'discrimination', 'other'];
const COLORS = ['#6d5bf0', '#06b6d4', '#f59e0b', '#c026d3'];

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

export default function DeanDashboard() {
  const { t, categoryLabel, statusLabel } = useI18n();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({ status: '', category: '', urgency: '', sentiment: '' });
  const [page, setPage] = useState(1);
  const [inbox, setInbox] = useState({ data: [], total: 0, limit: 8 });
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState({ message: '', newStatus: 'under_review' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/dean/stats').then(setStats).catch((e) => setError(e.message));
  }, []);

  const loadInbox = useCallback(() => {
    const params = new URLSearchParams({ page, limit: 8 });
    if (filters.status) params.set('status', filters.status);
    if (filters.category) params.set('category', filters.category);
    if (filters.urgency) params.set('urgency', filters.urgency);
    if (filters.sentiment) params.set('sentiment', filters.sentiment);
    if (filters.urgency) params.set('sort', 'urgency');
    api(`/dean/complaints?${params}`).then(setInbox).catch((e) => setError(e.message));
  }, [filters, page]);
  useEffect(loadInbox, [loadInbox]);

  const respond = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/dean/complaints/${selected.id}/respond`, { method: 'POST', body: reply });
      setSelected(null);
      setReply({ message: '', newStatus: 'under_review' });
      loadInbox();
      api('/dean/stats').then(setStats).catch(() => {});
      toast.push(t('Send reply & notify student'));
    } catch (err) {
      setError(err.message);
      toast.push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const pages = Math.max(1, Math.ceil(inbox.total / inbox.limit));
  const statusCount = (s) => stats?.byStatus.find((r) => r.status === s)?.n ?? 0;
  const total = stats ? stats.byStatus.reduce((a, r) => a + r.n, 0) : 0;
  const categoryData = (stats?.byCategory || []).map((r) => ({ ...r, label: categoryLabel(r.category) }));

  return (
    <div className="page">
      <h1 className="page-title">{t('Dean — complaints inbox')}</h1>
      <p className="page-sub">{t("Only you can see complaints. The student's identity is never stored with the case.")}</p>
      {error && <div className="form-error">{error}</div>}

      {!stats ? (
        <SkeletonPage />
      ) : (
        <>
          <div className="grid cols-4">
            <StatCard icon="📥" label={t('Total complaints')}>{total}</StatCard>
            <StatCard icon="🆕" variant="v2" label={t('New')}>{statusCount('new')}</StatCard>
            <StatCard icon="🕐" variant="v4" label={t('Under review')}>{statusCount('under_review')}</StatCard>
            <StatCard icon="✅" variant="v3" label={t('Resolved')}>{statusCount('resolved')}</StatCard>
          </div>

          <div className="grid cols-3" style={{ marginTop: 18 }}>
            <div className="card">
              <h3>{t('By category')}</h3>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={categoryData} dataKey="n" nameKey="label" outerRadius={80} innerRadius={46} paddingAngle={3} isAnimationActive={false}>
                    {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3>{t('Complaints per week')}</h3>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={stats.overTime}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="week" tick={{ ...AXIS_TICK, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} />
                  <Line type="monotone" dataKey="n" stroke="#6d5bf0" strokeWidth={3} dot={{ r: 4, fill: '#6d5bf0', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} name={t('Total complaints')} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3>{t('Most-complained lecturers')}</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={stats.byLecturer} layout="vertical">
                  {barGradient('deanBar', '#22d3ee', '#0ea5e9')}
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={110} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} cursor={CURSOR_STYLE} />
                  <Bar dataKey="n" fill="url(#deanBar)" radius={[0, 8, 8, 0]} name={t('Total complaints')} maxBarSize={26} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <h3>{t('Inbox')}</h3>
        <div className="filters">
          <label>{t('Status')}
            <select value={filters.status} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, status: e.target.value })); }}>
              <option value="">{t('All')}</option>
              <option value="new">{t('New')}</option>
              <option value="under_review">{t('Under review')}</option>
              <option value="resolved">{t('Resolved')}</option>
            </select>
          </label>
          <label>{t('Category')}
            <select value={filters.category} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, category: e.target.value })); }}>
              <option value="">{t('All')}</option>
              {CATEGORY_KEYS.map((v) => <option key={v} value={v}>{categoryLabel(v)}</option>)}
            </select>
          </label>
          <label>{t('Urgency')}
            <select value={filters.urgency} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, urgency: e.target.value })); }}>
              <option value="">{t('All')}</option>
              <option value="high">{t('High')}</option>
              <option value="medium">{t('Medium')}</option>
              <option value="low">{t('Low')}</option>
            </select>
          </label>
          <label>{t('Sentiment')}
            <select value={filters.sentiment} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, sentiment: e.target.value })); }}>
              <option value="">{t('All')}</option>
              <option value="negative">{t('Negative')}</option>
              <option value="positive">{t('Positive')}</option>
            </select>
          </label>
        </div>
        {inbox.data.length === 0 && <div className="empty">{t('No complaints match these filters 🎉')}</div>}
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>{t('Subject')}</th><th>{t('Filed by')}</th><th>{t('Auto-analysis')}</th><th>{t('Category')}</th><th>{t('Lecturer')}</th><th>{t('Status')}</th><th>{t('Filed')}</th><th></th></tr></thead>
            <tbody>
              {inbox.data.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.subject}</strong>{c.escalated && <span className="badge escalated">{t('escalated')}</span>}</td>
                  <td>
                    {c.is_anonymous
                      ? <span className="badge">{t('Anonymous 🔒')}</span>
                      : <span className="badge ok">{c.reporter_name || t('Named')}</span>}
                  </td>
                  <td>
                    {c.urgency && <span className={`badge ${c.urgency}`}>{t(c.urgency === 'high' ? 'High' : c.urgency === 'medium' ? 'Medium' : 'Low')}</span>}
                    {c.sentiment && <span className="hint" style={{ marginInlineStart: 6 }}>{t(c.sentiment === 'negative' ? 'Negative' : 'Positive')}</span>}
                  </td>
                  <td>{categoryLabel(c.category)}</td>
                  <td>{c.lecturer_name || '—'}{c.course_code ? ` (${c.course_code})` : ''}</td>
                  <td><span className={`badge ${c.status}`}>{statusLabel(c.status)}</span></td>
                  <td>{new Date(c.created_at).toLocaleDateString()}</td>
                  <td><button className="btn btn-ghost" onClick={() => setSelected(c)}>{t('Open')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← {t('Prev')}</button>
          <span>{t('Page {page} of {pages}', { page, pages })}</span>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{t('Next')} →</button>
        </div>
      </div>

      {selected && (
        <div className="card" style={{ marginTop: 18, borderColor: 'var(--brand)', boxShadow: 'var(--ring)' }}>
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
          {(selected.urgency || selected.sentiment) && (
            <p className="hint">
              {t('Text analysis')}: {selected.urgency ? t(selected.urgency === 'high' ? 'High urgency' : selected.urgency === 'medium' ? 'Medium urgency' : 'Low urgency') : '—'}
              {selected.sentiment ? ` · ${t(selected.sentiment === 'negative' ? 'Negative sentiment' : 'Positive sentiment')}` : ''}
              {typeof selected.urgency_score === 'number' ? ` · ${(selected.urgency_score * 100).toFixed(0)}%` : ''}
            </p>
          )}
          <p>{selected.body}</p>
          {selected.attachment_url && (
            <p><a href={selected.attachment_url} target="_blank" rel="noreferrer">{t('View attached evidence ↗')}</a></p>
          )}
          <form onSubmit={respond}>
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
              <button className="btn btn-primary" disabled={busy}>{busy ? t('Sending…') : t('Send reply & notify student')}</button>              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>{t('Close')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
