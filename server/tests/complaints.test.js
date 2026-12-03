const { agent, db, resetDb, createUser, login, createComplaint } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

describe('anonymous complaints', () => {
  let studentToken, deanToken, studentId;

  beforeEach(async () => {
    studentId = await createUser('student', 's@voicebox.dev');
    await createUser('dean', 'd@voicebox.dev');
    studentToken = (await login('s@voicebox.dev')).token;
    deanToken = (await login('d@voicebox.dev')).token;
  });

  test('19. submitting a complaint returns a one-time tracking code', async () => {
    const res = await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ category: 'grading_unfairness', subject: 'Unfair midterm', body: 'The grading ignored the model answer.' });
    expect(res.status).toBe(201);
    expect(res.body.trackingCode).toMatch(/^VB-[A-Z2-9]{8}$/);
    const rows = await db.query('SELECT * FROM complaints');
    const cols = Object.keys(rows.rows[0]);
    expect(cols.some((c) => c.includes('student'))).toBe(false);
  });

  test('20. anyone with the code can track status without login', async () => {
    const { code } = await createComplaint();
    const res = await agent().get(`/api/v1/complaints/track/${code}`);
    expect(res.status).toBe(200);
    expect(res.body.complaint.status).toBe('new');
  });

  test('21. a wrong tracking code returns 404', async () => {
    const res = await agent().get('/api/v1/complaints/track/VB-NOPE0000');
    expect(res.status).toBe(404);
  });

  test('22. dean reply updates status, stores response and notifies the student', async () => {
    const { id, code } = await createComplaint();
    await db.query('INSERT INTO complaint_owners (complaint_id, student_id) VALUES ($1,$2)', [id, studentId]);
    const res = await agent()
      .post(`/api/v1/dean/complaints/${id}/respond`)
      .set('Authorization', `Bearer ${deanToken}`)
      .send({ message: 'We are looking into it.', newStatus: 'under_review' });
    expect(res.status).toBe(200);
    const track = await agent().get(`/api/v1/complaints/track/${code}`);
    expect(track.body.complaint.status).toBe('under_review');
    expect(track.body.responses).toHaveLength(1);
    const notifs = await db.query('SELECT * FROM notifications WHERE user_id = $1', [studentId]);
    expect(notifs.rows).toHaveLength(1);
    expect(notifs.rows[0].type).toBe('complaint_reply');
  });

  test('23. dean inbox is paginated and hides student identity', async () => {
    await createComplaint();
    const res = await agent().get('/api/v1/dean/complaints?page=1&limit=10').set('Authorization', `Bearer ${deanToken}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    const cols = Object.keys(res.body.data[0]);
    expect(cols.some((c) => c.includes('student'))).toBe(false);
  });

  test('24. a student cannot respond to complaints (RBAC)', async () => {
    const { id } = await createComplaint();
    const res = await agent()
      .post(`/api/v1/dean/complaints/${id}/respond`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'x', newStatus: 'resolved' });
    expect(res.status).toBe(403);
  });
});

describe('admin & misc', () => {
  test('25. admin creates a course; student cannot', async () => {
    await createUser('admin', 'a@voicebox.dev');
    const studentId = await createUser('student', 's@voicebox.dev');
    expect(studentId).toBeGreaterThan(0);
    const adminToken = (await login('a@voicebox.dev')).token;
    const studentToken = (await login('s@voicebox.dev')).token;

    const created = await agent()
      .post('/api/v1/admin/courses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'CS999', name: 'Special Topics', semester: 'Fall 2026' });
    expect(created.status).toBe(201);

    const forbidden = await agent()
      .post('/api/v1/admin/courses')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ code: 'CS998', name: 'Nope', semester: 'Fall 2026' });
    expect(forbidden.status).toBe(403);
  });

  test('26. unknown API route returns the standard error shape', async () => {
    const res = await agent().get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('25. markup in subject and body is stripped before storage', async () => {
    await createUser('student', 'markup@voicebox.dev');
    const token = (await login('markup@voicebox.dev')).token;
    const res = await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category: 'other',
        subject: '<img src=x onerror=alert(1)>Broken lab',
        body: '<script>alert(1)</script>The lab machines are all broken.',
      });
    expect(res.status).toBe(201);
    const row = await db.query('SELECT subject, body FROM complaints ORDER BY id DESC LIMIT 1');
    expect(row.rows[0].subject).not.toContain('<');
    expect(row.rows[0].body).not.toContain('<script>');
    expect(row.rows[0].body).toContain('lab machines');
  });
});
