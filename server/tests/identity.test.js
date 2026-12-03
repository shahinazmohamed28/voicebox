const { agent, db, resetDb, createUser, login, createComplaint } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

const body = {
  category: 'grading_unfairness',
  subject: 'Unfair midterm grading',
  body: 'The grading ignored the model answer we were given.',
};

describe('anonymous or named complaints', () => {
  let studentId, studentToken, deanToken, lecturerToken;

  beforeEach(async () => {
    studentId = await createUser('student', 's@voicebox.dev');
    await createUser('dean', 'd@voicebox.dev');
    await createUser('lecturer', 'l@voicebox.dev');
    studentToken = (await login('s@voicebox.dev')).token;
    deanToken = (await login('d@voicebox.dev')).token;
    lecturerToken = (await login('l@voicebox.dev')).token;
  });

  test('58. a complaint is anonymous by default and stores no reporter', async () => {
    const res = await agent().post('/api/v1/complaints').set('Authorization', `Bearer ${studentToken}`).send(body);
    expect(res.status).toBe(201);
    expect(res.body.anonymous).toBe(true);
    const row = (await db.query('SELECT is_anonymous, reporter_id FROM complaints WHERE id = $1', [res.body.id])).rows[0];
    expect(row.is_anonymous).toBe(true);
    expect(row.reporter_id).toBeNull();
  });

  test('59. a named complaint stores the reporter and shows the dean who filed it', async () => {
    await db.query("UPDATE users SET university_id = '692400999' WHERE id = $1", [studentId]);
    const res = await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ ...body, anonymous: false });
    expect(res.status).toBe(201);
    expect(res.body.anonymous).toBe(false);

    const inbox = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${deanToken}`);
    const row = inbox.body.data.find((c) => c.id === res.body.id);
    expect(row.is_anonymous).toBe(false);
    expect(row.reporter_name).toBe('Test student');
    expect(row.reporter_email).toBe('s@voicebox.dev');
    expect(row.reporter_university_id).toBe('692400999');
  });

  test('60. the dean gets no identity fields for an anonymous complaint', async () => {
    await agent().post('/api/v1/complaints').set('Authorization', `Bearer ${studentToken}`).send(body);
    const inbox = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${deanToken}`);
    const row = inbox.body.data[0];
    expect(row.is_anonymous).toBe(true);
    expect(row.reporter_name).toBeNull();
    expect(row.reporter_email).toBeNull();
    expect(row.reporter_university_id).toBeNull();
  });

  test('61. the database itself refuses an anonymous complaint with a reporter', async () => {
    await expect(
      db.query(
        `INSERT INTO complaints (tracking_code_hash, category, subject, body, is_anonymous, reporter_id)
         VALUES ('hash-constraint-test', 'other', 'Subject', 'Body text', true, $1)`,
        [studentId]
      )
    ).rejects.toThrow(/complaints_identity_check/);
  });

  test('62. a lecturer can never read complaints or identities (RBAC)', async () => {
    const list = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${lecturerToken}`);
    expect(list.status).toBe(403);
  });

  test('63. /mine lists named complaints only', async () => {
    await agent().post('/api/v1/complaints').set('Authorization', `Bearer ${studentToken}`).send(body);
    const named = await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ ...body, subject: 'Named complaint subject', anonymous: false });
    const mine = await agent().get('/api/v1/complaints/mine').set('Authorization', `Bearer ${studentToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].id).toBe(named.body.id);
  });

  test('64. a dean reply notifies the reporter of a named complaint only', async () => {
    const named = await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ ...body, anonymous: false });
    await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ ...body, subject: 'Anonymous one here' });

    const anonId = (await db.query('SELECT id FROM complaints WHERE is_anonymous = true')).rows[0].id;

    await agent()
      .post(`/api/v1/dean/complaints/${named.body.id}/respond`)
      .set('Authorization', `Bearer ${deanToken}`)
      .send({ message: 'We are looking into it.', newStatus: 'under_review' });
    await agent()
      .post(`/api/v1/dean/complaints/${anonId}/respond`)
      .set('Authorization', `Bearer ${deanToken}`)
      .send({ message: 'We are looking into it.', newStatus: 'under_review' });

    const notifs = await db.query('SELECT payload FROM notifications WHERE user_id = $1', [studentId]);
    expect(notifs.rows).toHaveLength(1);
    expect(notifs.rows[0].payload.complaintId).toBe(named.body.id);
  });

  test('65. registration requires a 9-digit university ID', async () => {
    const missing = await agent().post('/api/v1/auth/register').send({
      name: 'No ID', email: 'noid@voicebox.dev', password: 'Passw0rd!',
    });
    expect(missing.status).toBe(422);

    const short = await agent().post('/api/v1/auth/register').send({
      name: 'Short ID', email: 'short@voicebox.dev', password: 'Passw0rd!', universityId: '12345',
    });
    expect(short.status).toBe(422);

    const ok = await agent().post('/api/v1/auth/register').send({
      name: 'Good ID', email: 'good@voicebox.dev', password: 'Passw0rd!', universityId: '692400777',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.user.university_id).toBe('692400777');

    const duplicate = await agent().post('/api/v1/auth/register').send({
      name: 'Dupe ID', email: 'dupe@voicebox.dev', password: 'Passw0rd!', universityId: '692400777',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('UNIVERSITY_ID_TAKEN');
  });

  test('66. tracking a complaint by code never returns an identity', async () => {
    const { code } = await createComplaint({ reporterId: studentId });
    const res = await agent().get(`/api/v1/complaints/track/${code}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.complaint).some((k) => k.includes('reporter'))).toBe(false);
  });
});
