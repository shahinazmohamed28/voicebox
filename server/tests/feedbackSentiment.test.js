const { agent, db, resetDb, createUser, login, seedCatalog, feedbackBody } = require('./helpers');
const { scoreFeedbackComment } = require('../src/ml/feedbackSentiment');

beforeEach(resetDb);
afterAll(() => db.pool.end());

describe('lecturer feedback comment sentiment', () => {
  test('scorer labels clear comments in English and Arabic', () => {
    expect(scoreFeedbackComment('Great lecturer, explains very clearly and always helpful').sentiment).toBe('positive');
    expect(scoreFeedbackComment('The lecture is boring and the slides are unreadable').sentiment).toBe('negative');
    expect(scoreFeedbackComment('شرح ممتاز ودكتور محترم جدا').sentiment).toBe('positive');
    expect(scoreFeedbackComment('الشرح مش واضح خالص').sentiment).toBe('negative');
  });

  test('negation flips a word, and a mixed comment gets no label', () => {
    expect(scoreFeedbackComment('The explanation is not clear at all').sentiment).toBe('negative');
    expect(scoreFeedbackComment('Clear explanation but boring slides')).toBeNull();
  });

  test('a contrast word with both sides gives no label (mixed)', () => {
    expect(scoreFeedbackComment('التفاعل كويس بس الأمثلة محتاجة تكون أوضح')).toBeNull();
    expect(scoreFeedbackComment('المادة صعبة بس الشرح بيخليها مفهومة')).toBeNull();
    expect(scoreFeedbackComment('Great explanations however the slides are boring')).toBeNull();
    // "needs" alone never makes a comment negative
    expect(scoreFeedbackComment('ممتاز محتاج أكتر منه').sentiment).toBe('positive');
    // contrast word with only one side still labels
    expect(scoreFeedbackComment('الشرح ممتاز بس الوقت قصير').sentiment).toBe('positive');
  });

  test('empty or too short comments get no label', () => {
    expect(scoreFeedbackComment('')).toBeNull();
    expect(scoreFeedbackComment(null)).toBeNull();
    expect(scoreFeedbackComment('ok')).toBeNull();
    expect(scoreFeedbackComment('Good')).toBeNull();
  });

  test('scorer takes text only and returns no identity', () => {
    const out = scoreFeedbackComment('Great lecturer, explains very clearly');
    expect(Object.keys(out).sort()).toEqual(['score', 'sentiment', 'source']);
  });

  describe('through the API', () => {
    let lecturer, courseId, lecturerToken, deanToken;
    const post = (token, body) =>
      agent().post('/api/v1/feedback').set('Authorization', `Bearer ${token}`).send(body);

    beforeEach(async () => {
      await createUser('student', 's@voicebox.dev');
      lecturer = await createUser('lecturer', 'l@voicebox.dev');
      await createUser('dean', 'd@voicebox.dev');
      courseId = await seedCatalog(lecturer);
      lecturerToken = (await login('l@voicebox.dev')).token;
      deanToken = (await login('d@voicebox.dev')).token;
    });

    async function fiveResponses(comments) {
      for (let i = 0; i < 5; i += 1) {
        const email = `bulk${i}@voicebox.dev`;
        await createUser('student', email);
        const token = (await login(email)).token;
        const res = await post(token, { ...feedbackBody(courseId, lecturer), comment: comments[i] });
        expect(res.status).toBe(201);
      }
    }

    test('lecturer sees the label per comment once five responses exist', async () => {
      await fiveResponses([
        'Great lecturer, explains very clearly',
        'The lecture is boring and the slides are unreadable',
        'ok',
        '',
        'شرح ممتاز ودكتور محترم جدا',
      ]);
      const res = await agent().get('/api/v1/feedback/received').set('Authorization', `Bearer ${lecturerToken}`);
      expect(res.body.locked).toBe(false);
      const byComment = Object.fromEntries(res.body.data.map((r) => [r.comment, r.comment_sentiment]));
      expect(byComment['Great lecturer, explains very clearly']).toBe('positive');
      expect(byComment['The lecture is boring and the slides are unreadable']).toBe('negative');
      expect(byComment.ok).toBeNull();
      const empty = res.body.data.find((r) => !r.comment);
      expect(empty.comment_sentiment).toBeNull();
      expect(byComment['شرح ممتاز ودكتور محترم جدا']).toBe('positive');
    });

    test('below five responses nothing is returned, labels included', async () => {
      const token = (await login('s@voicebox.dev')).token;
      await post(token, { ...feedbackBody(courseId, lecturer), comment: 'Great lecturer, explains very clearly' });
      const res = await agent().get('/api/v1/feedback/received').set('Authorization', `Bearer ${lecturerToken}`);
      expect(res.body.locked).toBe(true);
      expect(res.body.data).toEqual([]);
      expect(JSON.stringify(res.body)).not.toMatch(/sentiment|positive|negative/);
    });

    test('students and the dean cannot read feedback labels', async () => {
      await fiveResponses(Array(5).fill('Great lecturer, explains very clearly'));
      const studentToken = (await login('s@voicebox.dev')).token;
      for (const token of [studentToken, deanToken]) {
        const received = await agent().get('/api/v1/feedback/received').set('Authorization', `Bearer ${token}`);
        expect(received.status).toBe(403);
      }
      const mine = await agent().get('/api/v1/feedback/mine').set('Authorization', `Bearer ${studentToken}`);
      expect(JSON.stringify(mine.body)).not.toMatch(/sentiment/);
      const stats = await agent().get('/api/v1/feedback/stats').set('Authorization', `Bearer ${deanToken}`);
      expect(stats.status).toBe(403);
    });
  });
});
