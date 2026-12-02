import { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { api } from '../api';

const CATEGORY_LABELS = {
  inappropriate_conduct: 'Inappropriate conduct',
  grading_unfairness: 'Grading unfairness',
  discrimination: 'Discrimination',
  other: 'Other',
};
const COLORS = ['#4f46e5', '#0ea5e9', '#f59e0b', '#8b5cf6'];

export default function DeanDashboard() {
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({ status: '', category: '' });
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
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const pages = Math.max(1, Math.ceil(inbox.total / inbox.limit));

  return (
    <div className="page">
      <h1 className="page-title">Dean — complaints inbox</h1>
      <p className="page-sub">Only you can see complaints. The student's identity is never stored with the case.</p>
      {error && <div className="form-error">{error}</div>}

      {stats && (
        <div className="grid cols-3">
          <div className="card">
            <h3>By category</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={stats.byCategory} dataKey="n" nameKey="category" outerRadius={80} isAnimationActive={false}>
                  {stats.byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(value, name) => [value, CATEGORY_LABELS[name] || name]} />
                <Legend formatter={(v) => CATEGORY_LABELS[v] || v} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="card">
            <h3>Complaints per week</h3>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={stats.overTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6e8f2" />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="n" stroke="#4f46e5" strokeWidth={2.5} name="Complaints" isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="card">
            <h3>Most-complained lecturers</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.byLecturer} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e6e8f2" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="n" fill="#0ea5e9" radius={[0, 6, 6, 0]} name="Complaints" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <h3>Inbox</h3>
        <div className="filters">
          <label>Status
            <select value={filters.status} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, status: e.target.value })); }}>
              <option value="">All</option>
              <option value="new">New</option>
              <option value="under_review">Under review</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
          <label>Category
            <select value={filters.category} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, category: e.target.value })); }}>
              <option value="">All</option>
              {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        {inbox.data.length === 0 && <div className="empty">No complaints match these filters 🎉</div>}
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Subject</th><th>Category</th><th>Lecturer</th><th>Status</th><th>Filed</th><th></th></tr></thead>
            <tbody>
              {inbox.data.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.subject}</strong>{c.escalated && <span className="badge escalated">escalated</span>}</td>
                  <td>{CATEGORY_LABELS[c.category]}</td>
                  <td>{c.lecturer_name || '—'}{c.course_code ? ` (${c.course_code})` : ''}</td>
                  <td><span className={`badge ${c.status}`}>{c.status.replace('_', ' ')}</span></td>
                  <td>{new Date(c.created_at).toLocaleDateString()}</td>
                  <td><button className="btn btn-ghost" onClick={() => setSelected(c)}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
          <span>Page {page} of {pages}</span>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </div>
      </div>

      {selected && (
        <div className="card" style={{ marginTop: 18, borderColor: 'var(--brand)' }}>
          <h3>{selected.subject}</h3>
          <p>{selected.body}</p>
          {selected.attachment_url && (
            <p><a href={selected.attachment_url} target="_blank" rel="noreferrer">View attached evidence ↗</a></p>
          )}
          <form onSubmit={respond}>
            <label className="field">
              <span>Your reply (the student reads it via the tracking code)</span>
              <textarea value={reply.message} onChange={(e) => setReply((r) => ({ ...r, message: e.target.value }))} required />
            </label>
            <label className="field">
              <span>Set status</span>
              <select value={reply.newStatus} onChange={(e) => setReply((r) => ({ ...r, newStatus: e.target.value }))}>
                <option value="under_review">Under review</option>
                <option value="resolved">Resolved</option>
              </select>
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send reply & notify student'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>Close</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
