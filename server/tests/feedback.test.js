const { agent, db, resetDb, createUser, login, seedCatalog, feedbackBody } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

describe('feedback anonymity, thresholds & RBAC', () => {
  let lecturer, dean, courseId, lecturerToken, deanToken;

  beforeEach(async () => {
    await createUser('student', 's@voicebox.dev');
    lecturer = await createUser('lecturer', 'l@voicebox.dev');
    dean = await createUser('dean', 'd@voicebox.dev');
    courseId = await seedCatalog(lecturer);
    lecturerToken = (await login('l@voicebox.dev')).token;
    deanToken = (await login('d@voicebox.dev')).token;
  });

  const postFeedback = (token, body) =>
    agent().post('/api/v1/feedback').set('Authorization', `Bearer ${token}`).send(body);

  /** Five different students rate the same course/lecturer: the anonymity threshold. */
  async function seedFiveResponses() {
    for (let i = 1; i <= 5; i += 1) {
      const email = `bulk${i}@voicebox.dev`;
      await createUser('student', email);
      const token = (await login(email)).token;
      const res = await postFeedback(token, { ...feedbackBody(courseId, lecturer), comment: `comment number ${i}` });
      expect(res.status).toBe(201);
    }
  }

  test('student submits anonymous feedback', async () => {
    const token = (await login('s@voicebox.dev')).token;
    const res = await postFeedback(token, feedbackBody(courseId, lecturer));
    expect(res.status).toBe(201);
  });

  test('feedback row stores no student identity', async () => {
    const token = (await login('s@voicebox.dev')).token;
    await postFeedback(token, feedbackBody(courseId, lecturer));
    const rows = await db.query('SELECT * FROM feedback');
    expect(rows.rows).toHaveLength(1);
    const cols = Object.keys(rows.rows[0]);
    expect(cols.some((c) => c.includes('student'))).toBe(false);
    expect(rows.rows[0].comment).toBe('Good course');
  });

  test('timestamps are stored with day precision only', async () => {
    const token = (await login('s@voicebox.dev')).token;
    await postFeedback(token, feedbackBody(courseId, lecturer));
    const types = await db.query(
      `SELECT table_name, data_type FROM information_schema.columns
       WHERE column_name = 'created_at' AND table_name IN ('feedback','feedback_submissions')`
    );
    expect(types.rows).toHaveLength(2);
    for (const row of types.rows) expect(row.data_type).toBe('date');
  });

  test('duplicate feedback for same course/lecturer/semester is rejected', async () => {
    const token = (await login('s@voicebox.dev')).token;
    await postFeedback(token, feedbackBody(courseId, lecturer));
    const res = await postFeedback(token, feedbackBody(courseId, lecturer));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  test('markup in a comment is stripped before storage', async () => {
    const token = (await login('s@voicebox.dev')).token;
    const res = await postFeedback(token, {
      ...feedbackBody(courseId, lecturer),
      comment: '<script>alert(1)</script>Great course',
    });
    expect(res.status).toBe(201);
    const row = await db.query('SELECT comment FROM feedback');
    expect(row.rows[0].comment).toBe('alert(1) Great course');
  });

  test('profanity in a comment is rejected', async () => {
    const token = (await login('s@voicebox.dev')).token;
    const res = await postFeedback(token, { ...feedbackBody(courseId, lecturer), comment: 'he is an idiot' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PROFANITY');
  });

  test('feedback for an unassigned lecturer/course pair is rejected', async () => {
    const token = (await login('s@voicebox.dev')).token;
    const otherLecturer = await createUser('lecturer', 'l2@voicebox.dev');
    const res = await postFeedback(token, feedbackBody(courseId, otherLecturer));
    expect(res.status).toBe(422);
  });

  test('a lecturer cannot submit feedback (RBAC)', async () => {
    const res = await postFeedback(lecturerToken, feedbackBody(courseId, lecturer));
    expect(res.status).toBe(403);
  });

  test('a student cannot call dean endpoints (RBAC)', async () => {
    const token = (await login('s@voicebox.dev')).token;
    const res = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('dean cannot read lecturer feedback (RBAC)', async () => {
    const res = await agent().get('/api/v1/feedback/received').set('Authorization', `Bearer ${deanToken}`);
    expect(res.status).toBe(403);
  });

  test('comments stay locked below the five-response threshold', async () => {
    const token = (await login('s@voicebox.dev')).token;
    await postFeedback(token, feedbackBody(courseId, lecturer));
    const res = await agent()
      .get('/api/v1/feedback/received?page=1&limit=10')
      .set('Authorization', `Bearer ${lecturerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(true);
    expect(res.body.minResponses).toBe(5);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.total).toBe(1);
  });

  test('stats stay locked below the five-response threshold', async () => {
    const token = (await login('s@voicebox.dev')).token;
    await postFeedback(token, feedbackBody(courseId, lecturer));
    const res = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${lecturerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(true);
    expect(res.body.byCategory).toBeUndefined();
    expect(res.body.responses).toBe(1);
  });

  test('lecturer sees only own feedback once five responses exist, paginated', async () => {
    await seedFiveResponses();
    const res = await agent()
      .get('/api/v1/feedback/received?page=1&limit=10')
      .set('Authorization', `Bearer ${lecturerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(false);
    expect(res.body.total).toBe(5);
    expect(res.body.data[0].overall_stars).toBe(4);
    const cols = Object.keys(res.body.data[0]);
    expect(cols.some((c) => c.includes('student'))).toBe(false);
  });

  test('lecturer stats return category averages at five responses', async () => {
    await seedFiveResponses();
    const res = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${lecturerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(false);
    expect(Number(res.body.byCategory.overall)).toBe(4);
    expect(res.body.byCategory.responses).toBe(5);
  });
});
