import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { api } from '../api';
import Stars from '../components/Stars';

const ISSUE_LABELS = {
  explanation_speed: 'Explanation speed',
  clarity: 'Clarity',
  interaction: 'Interaction',
  organization: 'Organization',
  grading: 'Grading',
};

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
            <div className="card"><div className="stat-label">Responses</div><div className="stat">{stats.byCategory.responses}</div></div>
            <div className="card"><div className="stat-label">Overall average</div><div className="stat">{stats.byCategory.overall ?? '—'}<small style={{ fontSize: 16, color: 'var(--muted)' }}>/5</small></div></div>
            <div className="card"><div className="stat-label">Courses rated</div><div className="stat">{stats.byCourse.length}</div></div>
            <div className="card">
              <div className="stat-label">Top mentioned issue</div>
              <div className="stat" style={{ fontSize: 20 }}>{stats.topIssues[0] ? ISSUE_LABELS[stats.topIssues[0].keyword] || stats.topIssues[0].keyword : '—'}</div>
            </div>
          </div>

          <div className="grid cols-2" style={{ marginTop: 18 }}>
            <div className="card">
              <h3>Average per category</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={categoryData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e8f2" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="avg" fill="#4f46e5" radius={[6, 6, 0, 0]} name="Average" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3>Semester-over-semester trend</h3>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={stats.bySemester}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e8f2" />
                  <XAxis dataKey="semester" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="overall" stroke="#0ea5e9" strokeWidth={2.5} dot={{ r: 4 }} name="Overall average" isAnimationActive={false} />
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
                <p key={i.keyword} style={{ margin: '6px 0' }}>
                  <strong>{ISSUE_LABELS[i.keyword] || i.keyword}</strong> — mentioned in {i.mentions} comment(s)
                </p>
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
