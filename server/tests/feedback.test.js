const { agent, db, resetDb, createUser, login, seedCatalog, feedbackBody } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

describe('feedback anonymity & RBAC', () => {
  let student, lecturer, dean, courseId, studentToken, lecturerToken, deanToken;

  beforeEach(async () => {
    student = await createUser('student', 's@voicebox.dev');
    lecturer = await createUser('lecturer', 'l@voicebox.dev');
    dean = await createUser('dean', 'd@voicebox.dev');
    courseId = await seedCatalog(lecturer);
    studentToken = (await login('s@voicebox.dev')).token;
    lecturerToken = (await login('l@voicebox.dev')).token;
    deanToken = (await login('d@voicebox.dev')).token;
  });

  const postFeedback = (token, body) =>
    agent().post('/api/v1/feedback').set('Authorization', `Bearer ${token}`).send(body);

  test('9. student submits anonymous feedback', async () => {
    const res = await postFeedback(studentToken, feedbackBody(courseId, lecturer));
    expect(res.status).toBe(201);
  });

  test('10. feedback row stores no student identity', async () => {
    await postFeedback(studentToken, feedbackBody(courseId, lecturer));
    const rows = await db.query('SELECT * FROM feedback');
    expect(rows.rows).toHaveLength(1);
    const cols = Object.keys(rows.rows[0]);
    expect(cols.some((c) => c.includes('student'))).toBe(false);
    expect(rows.rows[0].comment).toBe('Good course');
  });

  test('11. duplicate feedback for same course/lecturer/semester is rejected', async () => {
    await postFeedback(studentToken, feedbackBody(courseId, lecturer));
    const res = await postFeedback(studentToken, feedbackBody(courseId, lecturer));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  test('12. profanity in a comment is rejected', async () => {
    const res = await postFeedback(studentToken, { ...feedbackBody(courseId, lecturer), comment: 'he is an idiot' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PROFANITY');
  });

  test('13. feedback for an unassigned lecturer/course pair is rejected', async () => {
    const otherLecturer = await createUser('lecturer', 'l2@voicebox.dev');
    const res = await postFeedback(studentToken, feedbackBody(courseId, otherLecturer));
    expect(res.status).toBe(422);
  });

  test('14. a lecturer cannot submit feedback (RBAC)', async () => {
    const res = await postFeedback(lecturerToken, feedbackBody(courseId, lecturer));
    expect(res.status).toBe(403);
  });

  test('15. a student cannot call dean endpoints (RBAC)', async () => {
    const res = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  test('16. dean cannot read lecturer feedback (RBAC)', async () => {
    const res = await agent().get('/api/v1/feedback/received').set('Authorization', `Bearer ${deanToken}`);
    expect(res.status).toBe(403);
  });

  test('17. lecturer sees only own feedback, paginated', async () => {
    await postFeedback(studentToken, feedbackBody(courseId, lecturer));
    const res = await agent()
      .get('/api/v1/feedback/received?page=1&limit=10')
      .set('Authorization', `Bearer ${lecturerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].overall_stars).toBe(4);
    const cols = Object.keys(res.body.data[0]);
    expect(cols.some((c) => c.includes('student'))).toBe(false);
  });

  test('18. lecturer stats return category averages', async () => {
    await postFeedback(studentToken, feedbackBody(courseId, lecturer));
    const res = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${lecturerToken}`);
    expect(res.status).toBe(200);
    expect(Number(res.body.byCategory.overall)).toBe(4);
    expect(res.body.byCategory.responses).toBe(1);
  });
});
