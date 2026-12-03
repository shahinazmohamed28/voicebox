const { agent, db, resetDb, createUser, login } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

async function courseWithFeedback({ code, lecturerId, rows = 5 }) {
  const course = await db.query(
    'INSERT INTO courses (code, name, semester) VALUES ($1,$2,$3) RETURNING id',
    [code, `Test ${code}`, 'Fall 2026']
  );
  for (let i = 0; i < rows; i += 1) {
    await db.query(
      `INSERT INTO feedback (course_id, lecturer_id, semester, overall_stars, speed_stars,
         clarity_stars, interaction_stars, organization_stars, comment, created_at)
       VALUES ($1,$2,'Fall 2026',4,4,4,4,4,'clear slides', CURRENT_DATE)`,
      [course.rows[0].id, lecturerId]
    );
  }
  return course.rows[0].id;
}

describe('teaching assistant role', () => {
  test('1. a TA account can log in and lands with role ta', async () => {
    await createUser('ta', 'ta@voicebox.dev');
    const res = await agent().post('/api/v1/auth/login').send({ email: 'ta@voicebox.dev', password: 'Passw0rd!' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('ta');
    expect(res.body.accessToken).toBeTruthy();
  });

  test('2. a TA cannot reach admin endpoints', async () => {
    await createUser('ta', 'ta@voicebox.dev');
    const token = (await login('ta@voicebox.dev')).token;
    const res = await agent().get('/api/v1/admin/users').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('3. a TA cannot file feedback or complaints', async () => {
    await createUser('ta', 'ta@voicebox.dev');
    const token = (await login('ta@voicebox.dev')).token;
    const res = await agent().post('/api/v1/complaints').set('Authorization', `Bearer ${token}`).send({
      category: 'other', subject: 'Test subject', body: 'A body long enough to pass validation.',
    });
    expect(res.status).toBe(403);
  });

  test('4. a TA sees the dashboard of a course they assist on', async () => {
    const lecturerId = await createUser('lecturer', 'lec@voicebox.dev');
    const taId = await createUser('ta', 'ta@voicebox.dev');
    const courseId = await courseWithFeedback({ code: 'CSC3212', lecturerId });
    await db.query(
      "INSERT INTO course_lecturers (course_id, lecturer_id, staff_role) VALUES ($1,$2,'ta')",
      [courseId, taId]
    );

    const token = (await login('ta@voicebox.dev')).token;
    const res = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(false);
    expect(res.body.responses).toBe(5);
    expect(res.body.byCourse[0].code).toBe('CSC3212');
  });

  test('5. a TA sees nothing for a course they are not assigned to', async () => {
    const lecturerId = await createUser('lecturer', 'lec@voicebox.dev');
    await createUser('ta', 'ta@voicebox.dev');
    await courseWithFeedback({ code: 'CSC3104', lecturerId });

    const token = (await login('ta@voicebox.dev')).token;
    const res = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(true);
  });

  test('6. a lecturer only sees courses they teach, not a colleague course', async () => {
    const lecturerId = await createUser('lecturer', 'lec@voicebox.dev');
    const otherId = await createUser('lecturer', 'other@voicebox.dev');
    const mine = await courseWithFeedback({ code: 'CSC3201', lecturerId });
    const theirs = await courseWithFeedback({ code: 'INF3101', lecturerId: otherId });
    await db.query(
      "INSERT INTO course_lecturers (course_id, lecturer_id, staff_role) VALUES ($1,$2,'lecturer'), ($3,$4,'lecturer')",
      [mine, lecturerId, theirs, otherId]
    );

    const token = (await login('lec@voicebox.dev')).token;
    const res = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.responses).toBe(5);
    expect(res.body.byCourse.map((c) => c.code)).toEqual(['CSC3201']);
    expect(mine).toBeTruthy();
  });
});
