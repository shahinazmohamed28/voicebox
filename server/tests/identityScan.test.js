const { agent, db, resetDb, createUser, login, seedCatalog, feedbackBody } = require('./helpers');
const { findIdentifier, hasNameIntro } = require('../src/utils/identityScan');

beforeEach(resetDb);
afterAll(() => db.pool.end());

describe('identity scan (unit)', () => {
  test('finds a 9-digit university ID, including Arabic digits and grouped digits', () => {
    expect(findIdentifier('my id is 692400001 thanks')).toBe('university_id');
    expect(findIdentifier('رقمي الجامعي ٦٩٢٤٠٠٠٠١')).toBe('university_id');
    expect(findIdentifier('692 400 001')).toBe('university_id');
  });

  test('finds emails and phone numbers', () => {
    expect(findIdentifier('write to yara.ali@example.com please')).toBe('email');
    expect(findIdentifier('call 01012345678')).toBe('phone');
    expect(findIdentifier('واتساب ٠١٠١٢٣٤٥٦٧٨')).toBe('phone');
    expect(findIdentifier('+20 101 234 5678')).toBe('phone');
    expect(findIdentifier('reach me on +44 7911 123456')).toBe('phone');
  });

  test('ordinary numbers and text pass', () => {
    expect(findIdentifier('The lecture on 12 March ran 90 minutes and scored 85/100 in Fall 2026')).toBeNull();
    expect(findIdentifier('1234567890123')).toBeNull();
    expect(findIdentifier('12345678')).toBeNull();
    expect(findIdentifier('الدكتور بيشرح كويس والامتحان كان 50 درجة')).toBeNull();
    expect(findIdentifier('')).toBeNull();
    expect(findIdentifier(null)).toBeNull();
  });

  test('name introductions are detected in English and Arabic, plain words are not', () => {
    expect(hasNameIntro('Hi, my name is Yara and I study CS')).toBe(true);
    expect(hasNameIntro('أنا اسمي يارا')).toBe(true);
    expect(hasNameIntro('اسمى سارة')).toBe(true);
    expect(hasNameIntro('The lecturer called me out in class')).toBe(false);
    expect(hasNameIntro('المحاضر بيشرح كويس')).toBe(false);
    expect(hasNameIntro('اسمائهم مش واضحة')).toBe(false);
  });
});

describe('identity scan (API)', () => {
  let lecturer, courseId, token;
  const complaint = (overrides) => agent()
    .post('/api/v1/complaints')
    .set('Authorization', `Bearer ${token}`)
    .field('category', 'other')
    .field('subject', overrides.subject || 'Slides are crowded')
    .field('body', overrides.body)
    .field('anonymous', String(overrides.anonymous !== false));

  beforeEach(async () => {
    await createUser('student', 's@voicebox.dev');
    lecturer = await createUser('lecturer', 'l@voicebox.dev');
    courseId = await seedCatalog(lecturer);
    token = (await login('s@voicebox.dev')).token;
  });

  test('anonymous complaint with an ID, email or phone is rejected and not stored', async () => {
    for (const body of [
      'Please contact me, my university id is 692400001, thanks.',
      'Reply to yara@example.com about the grading problem.',
      'Call me on 01012345678 about the grading problem.',
      'رقمي الجامعي ٦٩٢٤٠٠٠٠١ والتصحيح فيه مشكلة',
    ]) {
      const res = await complaint({ body });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('IDENTITY_IN_TEXT');
      expect(JSON.stringify(res.body)).not.toMatch(/692400001|yara@|01012345678/);
    }
    const stored = await db.query('SELECT count(*)::int AS n FROM complaints');
    expect(stored.rows[0].n).toBe(0);
  });

  test('a name phrase is accepted with a warning', async () => {
    const res = await complaint({ body: 'My name is Yara and the grading was unfair in the midterm.' });
    expect(res.status).toBe(201);
    expect(res.body.warnings).toEqual(['NAME_PHRASE']);
  });

  test('a clean anonymous complaint has no warnings', async () => {
    const res = await complaint({ body: 'The grading was unfair in the midterm, please review it.' });
    expect(res.status).toBe(201);
    expect(res.body.warnings).toEqual([]);
  });

  test('a complaint filed in the student name is not scanned', async () => {
    const res = await complaint({ anonymous: false, body: 'You can reach me at 01012345678 about the grading problem.' });
    expect(res.status).toBe(201);
    expect(res.body.anonymous).toBe(false);
  });

  test('feedback comment with an identifier is rejected, a name phrase is warned', async () => {
    const post = (comment) => agent()
      .post('/api/v1/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...feedbackBody(courseId, lecturer), comment });
    const bad = await post('Great course, my email is yara@example.com');
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('IDENTITY_IN_TEXT');
    const stored = await db.query('SELECT count(*)::int AS n FROM feedback');
    expect(stored.rows[0].n).toBe(0);
    const warn = await post('أنا اسمي يارا والشرح كان ممتاز');
    expect(warn.status).toBe(201);
    expect(warn.body.warnings).toEqual(['NAME_PHRASE']);
  });
});
