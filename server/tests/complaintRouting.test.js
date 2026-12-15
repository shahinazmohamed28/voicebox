const { agent, db, resetDb, createUser, login, seedCatalog, createComplaint } = require('./helpers');

beforeEach(resetDb);
afterAll(() => db.pool.end());

/**
 * Complaint routing: a student chooses the dean or a specific doctor (lecturer
 * or TA). The recipient is enforced on the server: the dean's inbox shows only
 * dean complaints, a doctor sees only their own, and the student follows the
 * whole case with the same tracking code.
 */
describe('complaint routing: dean or doctor', () => {
  let studentId, studentToken, deanToken, lecturerToken, lecturerId, taId, otherLecturerId, courseId;

  const fileComplaint = (body) =>
    agent()
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ category: 'grading_unfairness', subject: 'Unfair midterm grading', body: 'The grading ignored the model answer.', ...body });

  beforeEach(async () => {
    studentId = await createUser('student', 's@voicebox.dev');
    await createUser('dean', 'd@voicebox.dev');
    lecturerId = await createUser('lecturer', 'l@voicebox.dev');
    taId = await createUser('ta', 't@voicebox.dev');
    otherLecturerId = await createUser('lecturer', 'l2@voicebox.dev');
    courseId = await seedCatalog(lecturerId);
    await db.query("INSERT INTO course_lecturers (course_id, lecturer_id, staff_role) VALUES ($1,$2,'ta')", [courseId, taId]);
    studentToken = (await login('s@voicebox.dev')).token;
    deanToken = (await login('d@voicebox.dev')).token;
    lecturerToken = (await login('l@voicebox.dev')).token;
  });

  test('a complaint addressed to a doctor is stored for that doctor, not the dean', async () => {
    const res = await fileComplaint({ recipient: 'lecturer', recipientId: lecturerId, courseId });
    expect(res.status).toBe(201);
    expect(res.body.recipient).toEqual({ type: 'lecturer', id: lecturerId });

    const row = await db.query('SELECT recipient_type, recipient_id, lecturer_id FROM complaints WHERE id = $1', [res.body.id]);
    expect(row.rows[0].recipient_type).toBe('lecturer');
    expect(row.rows[0].recipient_id).toBe(lecturerId);
    // the complaint is about the doctor it was sent to
    expect(row.rows[0].lecturer_id).toBe(lecturerId);

    const deanInbox = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${deanToken}`);
    expect(deanInbox.body.total).toBe(0);

    const staffInbox = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${lecturerToken}`);
    expect(staffInbox.status).toBe(200);
    expect(staffInbox.body.total).toBe(1);
    expect(staffInbox.body.data[0].id).toBe(res.body.id);
  });

  test('a complaint with no recipient goes to the dean, as every older complaint did', async () => {
    const res = await fileComplaint({});
    expect(res.status).toBe(201);
    expect(res.body.recipient).toEqual({ type: 'dean', id: null });
    const row = await db.query('SELECT recipient_type, recipient_id FROM complaints WHERE id = $1', [res.body.id]);
    expect(row.rows[0].recipient_type).toBe('dean');
    expect(row.rows[0].recipient_id).toBeNull();

    const deanInbox = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${deanToken}`);
    expect(deanInbox.body.total).toBe(1);
    const staffInbox = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${lecturerToken}`);
    expect(staffInbox.body.total).toBe(0);
  });

  test('a TA assigned to the course can receive a complaint too', async () => {
    const res = await fileComplaint({ recipient: 'lecturer', recipientId: taId, courseId });
    expect(res.status).toBe(201);
    const taToken = (await login('t@voicebox.dev')).token;
    const inbox = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${taToken}`);
    expect(inbox.body.total).toBe(1);
  });

  test('the doctor replies, the student sees the reply and the new status on the tracking page', async () => {
    const res = await fileComplaint({ recipient: 'lecturer', recipientId: lecturerId, courseId });
    const reply = await agent()
      .post(`/api/v1/staff/complaints/${res.body.id}/respond`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ message: 'I rechecked your paper and added the missing marks.', newStatus: 'resolved' });
    expect(reply.status).toBe(200);

    const track = await agent().get(`/api/v1/complaints/track/${res.body.trackingCode}`);
    expect(track.status).toBe(200);
    expect(track.body.complaint.status).toBe('resolved');
    expect(track.body.complaint.recipient_type).toBe('lecturer');
    expect(track.body.complaint.recipient_name).toBe('Test lecturer');
    expect(track.body.responses).toHaveLength(1);
    expect(track.body.responses[0].message).toContain('missing marks');
    expect(track.body.responses[0].new_status).toBe('resolved');
  });

  test('a named complaint notifies the student when the doctor replies', async () => {
    const res = await fileComplaint({ recipient: 'lecturer', recipientId: lecturerId, courseId, anonymous: false });
    expect(res.status).toBe(201);
    await agent()
      .post(`/api/v1/staff/complaints/${res.body.id}/respond`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ message: 'Fixed the mark.', newStatus: 'under_review' });
    const notifs = await db.query('SELECT type FROM notifications WHERE user_id = $1', [studentId]);
    expect(notifs.rows).toHaveLength(1);
    expect(notifs.rows[0].type).toBe('complaint_reply');
  });

  test('an anonymous complaint leaves no identity for the doctor to see', async () => {
    const res = await fileComplaint({ recipient: 'lecturer', recipientId: lecturerId, courseId });
    const inbox = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${lecturerToken}`);
    const complaint = inbox.body.data[0];
    expect(complaint.is_anonymous).toBe(true);
    expect(complaint.reporter_name).toBeNull();
    expect(complaint.reporter_email).toBeNull();
    expect(complaint.reporter_university_id).toBeNull();
    expect(Object.keys(complaint).some((c) => c.includes('student'))).toBe(false);
  });

  test('another doctor can neither see nor reply to it', async () => {
    const res = await fileComplaint({ recipient: 'lecturer', recipientId: lecturerId, courseId });
    const otherToken = (await login('l2@voicebox.dev')).token;
    const inbox = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${otherToken}`);
    expect(inbox.body.total).toBe(0);
    const reply = await agent()
      .post(`/api/v1/staff/complaints/${res.body.id}/respond`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ message: 'Not mine to answer.', newStatus: 'resolved' });
    expect(reply.status).toBe(404);
    const still = await db.query('SELECT status FROM complaints WHERE id = $1', [res.body.id]);
    expect(still.rows[0].status).toBe('new');
  });

  test('the dean cannot reply to a complaint addressed to a doctor, and vice versa', async () => {
    const toDoctor = await fileComplaint({ recipient: 'lecturer', recipientId: lecturerId, courseId });
    const deanReply = await agent()
      .post(`/api/v1/dean/complaints/${toDoctor.body.id}/respond`)
      .set('Authorization', `Bearer ${deanToken}`)
      .send({ message: 'Handled by the doctor.', newStatus: 'resolved' });
    expect(deanReply.status).toBe(404);

    const toDean = await fileComplaint({});
    const staffReply = await agent()
      .post(`/api/v1/staff/complaints/${toDean.body.id}/respond`)
      .set('Authorization', `Bearer ${lecturerToken}`)
      .send({ message: 'Not mine.', newStatus: 'resolved' });
    expect(staffReply.status).toBe(404);
  });

  test('a student cannot use the doctor endpoints (RBAC)', async () => {
    const { id } = await createComplaint();
    const inbox = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${studentToken}`);
    expect(inbox.status).toBe(403);
    const reply = await agent()
      .post(`/api/v1/staff/complaints/${id}/respond`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'x', newStatus: 'resolved' });
    expect(reply.status).toBe(403);
    const deanOnStaffRoute = await agent().get('/api/v1/staff/complaints').set('Authorization', `Bearer ${deanToken}`);
    expect(deanOnStaffRoute.status).toBe(403);
  });

  test('the recipient is validated: missing, not staff, or not assigned to the course', async () => {
    const missing = await fileComplaint({ recipient: 'lecturer' });
    expect(missing.status).toBe(422);

    const notStaff = await fileComplaint({ recipient: 'lecturer', recipientId: studentId });
    expect(notStaff.status).toBe(422);
    expect(notStaff.body.error.code).toBe('INVALID_RECIPIENT');

    const notAssigned = await fileComplaint({ recipient: 'lecturer', recipientId: otherLecturerId, courseId });
    expect(notAssigned.status).toBe(422);
    expect(notAssigned.body.error.code).toBe('INVALID_RECIPIENT');

    const rows = await db.query('SELECT count(*)::int AS n FROM complaints');
    expect(rows.rows[0].n).toBe(0);
  });

  test('a complaint filed before routing existed still opens in the dean inbox', async () => {
    // The helper inserts the old column set only, exactly like the 24 live rows.
    const { id } = await createComplaint();
    const row = await db.query('SELECT recipient_type, recipient_id FROM complaints WHERE id = $1', [id]);
    expect(row.rows[0].recipient_type).toBe('dean');
    expect(row.rows[0].recipient_id).toBeNull();
    const inbox = await agent().get('/api/v1/dean/complaints').set('Authorization', `Bearer ${deanToken}`);
    expect(inbox.body.total).toBe(1);
    expect(inbox.body.data[0].id).toBe(id);
  });
});
