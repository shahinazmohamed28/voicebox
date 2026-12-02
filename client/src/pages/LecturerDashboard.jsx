import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { api } from '../api';
import Stars from '../components/Stars';
import { TIP_STYLE, TIP_LABEL_STYLE, TIP_ITEM_STYLE, CURSOR_STYLE, AXIS_TICK, GRID_STROKE, barGradient } from '../components/chartTheme';

const ISSUE_LABELS = {
  explanation_speed: 'Explanation speed',
  clarity: 'Clarity',
  interaction: 'Interaction',
  organization: 'Organization',
  grading: 'Grading',
};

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

export default function LecturerDashboard() {
  const [stats, setStats] = useState(null);
  const [courses, setCourses] = useState([]);
  const [filters, setFilters] = useState({ courseId: '', semester: '' });
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState({ data: [], total: 0, limit: 8 });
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

  const categoryData = useMemo(() => stats && [
    { name: 'Overall', avg: Number(stats.byCategory.overall) || 0 },
    { name: 'Speed', avg: Number(stats.byCategory.speed) || 0 },
    { name: 'Clarity', avg: Number(stats.byCategory.clarity) || 0 },
    { name: 'Interaction', avg: Number(stats.byCategory.interaction) || 0 },
    { name: 'Organization', avg: Number(stats.byCategory.organization) || 0 },
  ], [stats]);

  const semesters = useMemo(() => [...new Set(courses.map((c) => c.semester))], [courses]);
  const pages = Math.max(1, Math.ceil(feedback.total / feedback.limit));

  return (
    <div className="page">
      <h1 className="page-title">My feedback dashboard</h1>
      <p className="page-sub">Anonymous ratings from your students. You can never see who wrote what — that is the point.</p>
      {error && <div className="form-error">{error}</div>}
      {!stats ? (
        <div className="loading"><div><div className="spinner" />Loading dashboard…</div></div>
      ) : (
        <>
          <div className="grid cols-4">
            <StatCard icon="🗳️" label="Responses">{stats.byCategory.responses}</StatCard>
            <StatCard icon="⭐" variant="v2" label="Overall average">
              {stats.byCategory.overall ?? '—'}<small style={{ fontSize: 16, color: 'var(--muted)', fontFamily: 'var(--font-body)' }}>/5</small>
            </StatCard>
            <StatCard icon="📚" variant="v3" label="Courses rated">{stats.byCourse.length}</StatCard>
            <StatCard icon="🔎" variant="v4" label="Top mentioned issue">
              <span style={{ fontSize: 19 }}>
                {stats.topIssues[0] ? ISSUE_LABELS[stats.topIssues[0].keyword] || stats.topIssues[0].keyword : '—'}
              </span>
            </StatCard>
          </div>

          <div className="grid cols-2" style={{ marginTop: 18 }}>
            <div className="card">
              <h3>Average per category</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={categoryData}>
                  {barGradient('barGrad')}
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 5]} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} cursor={CURSOR_STYLE} />
                  <Bar dataKey="avg" fill="url(#barGrad)" radius={[8, 8, 0, 0]} name="Average" maxBarSize={52} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3>Semester-over-semester trend</h3>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={stats.bySemester}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="semester" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 5]} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TIP_STYLE} labelStyle={TIP_LABEL_STYLE} itemStyle={TIP_ITEM_STYLE} />
                  <Legend />
                  <Line type="monotone" dataKey="overall" stroke="#06b6d4" strokeWidth={3} dot={{ r: 4, fill: '#06b6d4', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} name="Overall average" isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid cols-2" style={{ marginTop: 18 }}>
            <div className="card">
              <h3>Per course</h3>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Course</th><th>Average</th><th>Responses</th></tr></thead>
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
              <h3>Most-mentioned issues (auto summary)</h3>
              {stats.topIssues.length === 0 && <div className="empty">The weekly job has not computed summaries yet.</div>}
              {stats.topIssues.map((i) => (
                <div className="comment" key={i.keyword} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{ISSUE_LABELS[i.keyword] || i.keyword}</strong>
                  <span className="badge under_review">{i.mentions} mention(s)</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ marginTop: 18 }}>
            <h3>Comments</h3>
            <div className="filters">
              <label>Course
                <select value={filters.courseId} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, courseId: e.target.value })); }}>
                  <option value="">All courses</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                </select>
              </label>
              <label>Semester
                <select value={filters.semester} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, semester: e.target.value })); }}>
                  <option value="">All semesters</option>
                  {semesters.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>
            {feedback.data.length === 0 && <div className="empty">No feedback matches these filters yet.</div>}
            {feedback.data.map((f) => (
              <div className="comment" key={f.id}>
                <Stars value={f.overall_stars} /> <strong>{f.course_code}</strong> · {f.semester}
                {f.comment && <div style={{ marginTop: 6 }}>{f.comment}</div>}
                <div className="meta">
                  speed {f.speed_stars} · clarity {f.clarity_stars} · interaction {f.interaction_stars} · organization {f.organization_stars}
                </div>
              </div>
            ))}
            <div className="pager">
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
              <span>Page {page} of {pages}</span>
              <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
