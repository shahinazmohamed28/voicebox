const { agent, db, resetDb, createUser, login, password } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

describe('health & auth', () => {
  test('1. GET /api/health returns ok', async () => {
    const res = await agent().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('2. register rejects a weak password', async () => {
    const res = await agent().post('/api/v1/auth/register').send({
      name: 'New Student', email: 'new@voicebox.dev', password: 'short',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  test('3. register creates a student and returns tokens', async () => {
    const res = await agent().post('/api/v1/auth/register').send({
      name: 'New Student', email: 'new@voicebox.dev', password, universityId: '692400123',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('student');
    expect(res.body.accessToken).toBeTruthy();
    expect(res.headers['set-cookie'].join(';')).toContain('vb_refresh');
  });

  test('4. register blocks dean/admin self-registration', async () => {
    const res = await agent().post('/api/v1/auth/register').send({
      name: 'Fake Dean', email: 'dean2@voicebox.dev', password, role: 'dean',
    });
    expect(res.status).toBe(422);
  });

  test('5. login rejects a wrong password', async () => {
    await createUser('student', 's@voicebox.dev');
    const res = await agent().post('/api/v1/auth/login').send({ email: 's@voicebox.dev', password: 'WrongPass1' });
    expect(res.status).toBe(401);
  });

  test('6. login succeeds with correct credentials', async () => {
    await createUser('student', 's@voicebox.dev');
    const res = await agent().post('/api/v1/auth/login').send({ email: 's@voicebox.dev', password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  test('7. protected route without token returns 401', async () => {
    const res = await agent().get('/api/v1/catalog/courses');
    expect(res.status).toBe(401);
  });

  test('8. refresh rotation issues a new access token and revokes the old one', async () => {
    await createUser('student', 's@voicebox.dev');
    const first = await login('s@voicebox.dev');
    const res = await agent().post('/api/v1/auth/refresh').set('Cookie', first.cookies);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    // old cookie is now revoked
    const reuse = await agent().post('/api/v1/auth/refresh').set('Cookie', first.cookies);
    expect(reuse.status).toBe(401);
  });

  test('9. logout works without a valid access token (expired session can still close)', async () => {
    const res = await agent().post('/api/v1/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test('10. lecturer self-registration is refused; admins provision staff accounts', async () => {
    const res = await agent().post('/api/v1/auth/register').send({
      name: 'Fake Lecturer', email: 'lect@voicebox.dev', password, role: 'lecturer',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  test('11. registration creates an unverified account and a working activation link', async () => {
    const registered = await agent().post('/api/v1/auth/register').send({
      name: 'New Student', email: 'verify@voicebox.dev', password, universityId: '692400124',
    });
    expect(registered.status).toBe(201);
    expect(registered.body.user.email_verified).toBe(false);
    expect(registered.body.devVerifyUrl).toMatch(/verify-email\?token=/);

    const token = new URL(registered.body.devVerifyUrl).searchParams.get('token');
    const verified = await agent().post('/api/v1/auth/verify-email').send({ token });
    expect(verified.status).toBe(200);

    const me = await agent()
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${registered.body.accessToken}`);
    expect(me.body.user.email_verified).toBe(true);

    // single use: the same link cannot be replayed
    const replay = await agent().post('/api/v1/auth/verify-email').send({ token });
    expect(replay.status).toBe(400);
  });

  test('12. a bogus activation token is rejected', async () => {
    const res = await agent().post('/api/v1/auth/verify-email').send({ token: 'not-a-real-token' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VERIFY_INVALID');
  });

  test('13. without a mail provider the API says so, so the UI can hide resend', async () => {
    const registered = await agent().post('/api/v1/auth/register').send({
      name: 'No Mail', email: 'nomail@voicebox.dev', password, universityId: '692400125',
    });
    expect(registered.body.mailEnabled).toBe(false);
    expect(registered.body.emailVerificationSent).toBe(false);
    const auth = { Authorization: `Bearer ${registered.body.accessToken}` };
    const me = await agent().get('/api/v1/auth/me').set(auth);
    expect(me.body.mailEnabled).toBe(false);
    expect(JSON.stringify(me.body)).not.toMatch(/key|smtp/i);
    const resend = await agent().post('/api/v1/auth/resend-verification').set(auth);
    expect(resend.body.sent).toBe(false);
    expect(resend.body.mailEnabled).toBe(false);
  });
});
