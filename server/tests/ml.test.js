const { agent, db, resetDb, createUser, login, createComplaint } = require('./helpers');
const { scoreComplaint, overlay } = require('../src/ml/scorer');

beforeEach(resetDb);
afterAll(() => db.pool.end());

const highRisk = {
  category: 'inappropriate_conduct',
  subject: 'Threat after a complaint',
  body: 'The lecturer threatened to fail anyone who complains, and there is a bribe involved.',
};
const mild = {
  category: 'other',
  subject: 'Slides are crowded',
  body: 'The slides are crowded and the lecture ends early, please organise them better.',
};

describe('complaint scoring', () => {
  test('67. the scorer labels sentiment and urgency from text alone', () => {
    const scored = scoreComplaint(highRisk);
    expect(scored.sentiment).toBe('negative');
    expect(scored.urgency).toBe('high');
    expect(scored.urgencyScore).toBeGreaterThan(0);
    expect(scoreComplaint(mild).urgency).toBe('low');
  });

  test('68. the scorer never returns or accepts identity fields', () => {
    const scored = scoreComplaint({ ...highRisk, studentName: 'Yara', universityId: '692400001' });
    expect(Object.keys(scored).sort()).toEqual(
      ['modelVersion', 'sentiment', 'sentimentScore', 'urgency', 'urgencyScore']
    );
    expect(JSON.stringify(scored)).not.toMatch(/Yara|692400001/);
  });

  test('69. a submitted complaint is scored and stored, and the dean sees the labels', async () => {
    const student = await createUser('student', 's@voicebox.dev');
    await createUser('dean', 'd@voicebox.dev');
    const studentToken = (await login('s@voicebox.dev')).token;
    const deanToken = (await login('d@voicebox.dev')).token;

    const created = await agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send(highRisk);
    expect(created.status).toBe(201);

    const row = await db.query('SELECT sentiment, urgency, urgency_score, scored_at FROM complaints WHERE id=$1',
      [created.body.id]);
    expect(row.rows[0].sentiment).toBe('negative');
    expect(row.rows[0].urgency).toBe('high');
    expect(row.rows[0].scored_at).not.toBeNull();

    const inbox = await agent()
      .get('/api/v1/dean/complaints')
      .set('Authorization', `Bearer ${deanToken}`);
    expect(inbox.status).toBe(200);
    const item = inbox.body.data.find((c) => c.id === created.body.id);
    expect(item.sentiment).toBe('negative');
    expect(item.urgency).toBe('high');
    expect(item.reporter_name).toBeNull();
    expect(student).toBeTruthy();
  });

  test('70. the dean inbox filters and sorts by urgency', async () => {
    await createUser('student', 's2@voicebox.dev');
    await createUser('dean', 'd2@voicebox.dev');
    const deanToken = (await login('d2@voicebox.dev')).token;
    const low = await createComplaint({ code: 'VB-MLLOW001' });
    const high = await createComplaint({ code: 'VB-MLHIGH01' });
    await db.query("UPDATE complaints SET urgency='low', sentiment='negative' WHERE id=$1", [low.id]);
    await db.query("UPDATE complaints SET urgency='high', sentiment='negative' WHERE id=$1", [high.id]);

    const filtered = await agent()
      .get('/api/v1/dean/complaints?urgency=high')
      .set('Authorization', `Bearer ${deanToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.map((c) => c.id)).toEqual([high.id]);

    const sorted = await agent()
      .get('/api/v1/dean/complaints?sort=urgency')
      .set('Authorization', `Bearer ${deanToken}`);
    expect(sorted.body.data[0].id).toBe(high.id);

    const bySentiment = await agent()
      .get('/api/v1/dean/complaints?sentiment=positive')
      .set('Authorization', `Bearer ${deanToken}`);
    expect(bySentiment.body.data).toHaveLength(0);
  });

  test('71. a student and a lecturer cannot read the scored inbox', async () => {
    await createUser('student', 's3@voicebox.dev');
    await createUser('lecturer', 'l3@voicebox.dev');
    const studentToken = (await login('s3@voicebox.dev')).token;
    const lecturerToken = (await login('l3@voicebox.dev')).token;
    const asStudent = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${studentToken}`);
    const asLecturer = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${lecturerToken}`);
    expect(asStudent.status).toBe(403);
    expect(asLecturer.status).toBe(403);
  });

  test('72. the risk overlay matches whole words, not fragments', () => {
    // "سري" (secret) sits inside "سريع" (fast) and "امن" (security) inside "ضامن" (guarantor)
    expect(overlay('الدكتور بيشرح سريع جدا', 'low')).toBe('low');
    expect(overlay('لازم ضامن للتسجيل', 'low')).toBe('low');
    expect(overlay('the lecture is too fast and the room is small', 'low')).toBe('low');
  });

  test('73. the overlay still fires on real signals, including attached Arabic prefixes', () => {
    expect(overlay('الدكتور بيتحرش بالطالبات', 'low')).toBe('high');
    expect(overlay('نجح بالرشوة', 'low')).toBe('high');
    expect(overlay('والتحرش بيحصل في المعمل', 'low')).toBe('high');
    expect(overlay('فيه تهديدات للطلبة', 'low')).toBe('high');
    expect(overlay('he threatened me after I complained', 'low')).toBe('high');
    expect(overlay('there is harassment in the lab', 'low')).toBe('high');
    expect(overlay('the grades were unfair', 'low')).toBe('medium');
    expect(overlay('الدكتور ظلمني في الدرجات', 'low')).toBe('medium');
  });

  test('74. bribery phrased without the word "bribe" is high urgency', () => {
    expect(scoreComplaint({ body: 'الدكتور بياخد فلوس مقابل درجات إضافية' }).urgency).toBe('high');
    expect(overlay('he takes money for grades from some students', 'low')).toBe('high');
    expect(overlay('students must pay for grades', 'low')).toBe('high');
  });

  test('75. fast lectures and a guarantor stay out of high urgency', () => {
    expect(scoreComplaint({ body: 'الدكتور بيشرح سريع جدا' }).urgency).not.toBe('high');
    expect(scoreComplaint({ body: 'لازم ضامن للتسجيل' }).urgency).not.toBe('high');
  });
});
