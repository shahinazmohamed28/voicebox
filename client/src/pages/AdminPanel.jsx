import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useToast } from '../components/Toast';

export default function AdminPanel() {
  const { t } = useI18n();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [courseForm, setCourseForm] = useState({ code: '', name: '', semester: '' });
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'lecturer' });
  const [assign, setAssign] = useState({ courseId: '', lecturerId: '' });
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/admin/users').then((r) => setUsers(r.data)).catch((e) => setError(e.message));
    api('/catalog/courses').then((r) => setCourses(r.data)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const addCourse = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/admin/courses', { method: 'POST', body: courseForm });
      setCourseForm({ code: '', name: '', semester: '' });
      toast.push(t('Course added'));
      load();
    } catch (err) { setError(err.message); toast.push(err.message, 'error'); }
  };

  const addUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/admin/users', { method: 'POST', body: userForm });
      setUserForm({ name: '', email: '', password: '', role: 'lecturer' });
      toast.push(t('Account created'));
      load();
    } catch (err) { setError(err.message); toast.push(err.message, 'error'); }
  };

  const assignLecturer = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api(`/admin/courses/${assign.courseId}/lecturers`, { method: 'POST', body: { lecturerId: Number(assign.lecturerId) } });
      toast.push(t('Lecturer assigned'));
      load();
    } catch (err) { setError(err.message); toast.push(err.message, 'error'); }
  };

  const removeUser = async (id) => {
    if (!window.confirm(t('Delete this account?'))) return;
    await api(`/admin/users/${id}`, { method: 'DELETE' }).catch((e) => setError(e.message));
    load();
  };

  const lecturers = users.filter((u) => u.role === 'lecturer');
  const counts = {
    accounts: users.length,
    courses: courses.length,
    lecturers: lecturers.length,
    students: users.filter((u) => u.role === 'student').length,
  };
  const statCards = [
    ['👥', '', 'Accounts', counts.accounts],
    ['📚', 'v2', 'Courses', counts.courses],
    ['🧑‍🏫', 'v3', 'Lecturers', counts.lecturers],
    ['🎓', 'v4', 'Students', counts.students],
  ];

  return (
    <div className="page">
      <h1 className="page-title">{t('Admin panel')}</h1>
      <p className="page-sub">{t('Manage courses, lecturers and accounts. Anonymity is structural: there is nothing here that reveals who wrote feedback or complaints.')}</p>
      {error && <div className="form-error">{error}</div>}

      <div className="grid cols-4" style={{ marginBottom: 18 }}>
        {statCards.map(([icon, variant, label, value]) => (
          <div className="card stat-card hoverable" key={label}>
            <div className="stat-head">
              <span className={`stat-icon${variant ? ` ${variant}` : ''}`}>{icon}</span>
              <span className="stat-label">{t(label)}</span>
            </div>
            <div className="stat">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid cols-3">
        <form className="card" onSubmit={addCourse}>
          <h3>{t('Add a course')}</h3>
          <label className="field"><span>{t('Code')}</span><input type="text" value={courseForm.code} onChange={(e) => setCourseForm((f) => ({ ...f, code: e.target.value }))} placeholder="CS305" required /></label>
          <label className="field"><span>{t('Name')}</span><input type="text" value={courseForm.name} onChange={(e) => setCourseForm((f) => ({ ...f, name: e.target.value }))} placeholder="Web Engineering" required /></label>
          <label className="field"><span>{t('Semester')}</span><input type="text" value={courseForm.semester} onChange={(e) => setCourseForm((f) => ({ ...f, semester: e.target.value }))} placeholder="Fall 2026" required /></label>
          <button className="btn btn-primary">{t('Add course')}</button>
        </form>

        <form className="card" onSubmit={addUser}>
          <h3>{t('Create an account')}</h3>
          <label className="field"><span>{t('Name')}</span><input type="text" value={userForm.name} onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))} required /></label>
          <label className="field"><span>{t('Email')}</span><input type="email" value={userForm.email} onChange={(e) => setUserForm((f) => ({ ...f, email: e.target.value }))} required /></label>
          <label className="field"><span>{t('Temp password')}</span><input type="text" value={userForm.password} onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))} required /></label>
          <label className="field"><span>{t('Role')}</span>
            <select value={userForm.role} onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value }))}>
              <option value="lecturer">{t('Lecturer')}</option>
              <option value="dean">{t('Dean')}</option>
              <option value="admin">{t('Admin')}</option>
              <option value="student">{t('Student')}</option>
            </select>
          </label>
          <button className="btn btn-primary">{t('Create account')}</button>
        </form>

        <form className="card" onSubmit={assignLecturer}>
          <h3>{t('Assign lecturer to course')}</h3>
          <label className="field"><span>{t('Course')}</span>
            <select value={assign.courseId} onChange={(e) => setAssign((f) => ({ ...f, courseId: e.target.value }))} required>
              <option value="">{t('Choose…')}</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
            </select>
          </label>
          <label className="field"><span>{t('Lecturer')}</span>
            <select value={assign.lecturerId} onChange={(e) => setAssign((f) => ({ ...f, lecturerId: e.target.value }))} required>
              <option value="">{t('Choose…')}</option>
              {lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          <button className="btn btn-primary">{t('Assign')}</button>
        </form>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <h3>{t('Courses')}</h3>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>{t('Code')}</th><th>{t('Name')}</th><th>{t('Semester')}</th><th>{t('Lecturers')}</th></tr></thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.code}</strong></td>
                  <td>{c.name}</td>
                  <td>{c.semester}</td>
                  <td>{c.lecturers.map((l) => l.name).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <h3>{t('Accounts')}</h3>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>{t('Name')}</th><th>{t('Email')}</th><th>{t('Role')}</th><th>{t('Joined')}</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td><span className="role-chip">{t(u.role === 'admin' ? 'Admin' : u.role === 'dean' ? 'Dean' : u.role === 'lecturer' ? 'Lecturer' : 'Student')}</span></td>
                  <td>{new Date(u.created_at).toLocaleDateString()}</td>
                  <td><button className="btn btn-danger" onClick={() => removeUser(u.id)}>{t('Delete')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
