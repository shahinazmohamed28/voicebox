const request = require('supertest');
const bcrypt = require('bcryptjs');
const db = require('../src/db');
const { createApp } = require('../src/create-app');
const { hashTrackingCode } = require('../src/utils/tokens');

const app = createApp();
const agent = () => request(app);

const password = 'Passw0rd!';

async function resetDb() {
  await db.query(`TRUNCATE notifications, complaint_responses, complaints,
    feedback_submissions, feedback, course_lecturers, courses, refresh_tokens, issue_summaries, users
    RESTART IDENTITY CASCADE`);
}

async function createUser(role, email) {
  const hash = await bcrypt.hash(password, 4); // fast rounds in tests
  const result = await db.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id',
    [`Test ${role}`, email, hash, role]
  );
  return result.rows[0].id;
}

async function login(email) {
  const res = await agent().post('/api/v1/auth/login').send({ email, password });
  return { token: res.body.accessToken, cookies: res.headers['set-cookie'] };
}

async function seedCatalog(lecturerId) {
  const course = await db.query(
    "INSERT INTO courses (code, name, semester) VALUES ('CS101','Intro','Fall 2026') RETURNING id"
  );
  await db.query('INSERT INTO course_lecturers (course_id, lecturer_id) VALUES ($1,$2)', [
    course.rows[0].id, lecturerId,
  ]);
  return course.rows[0].id;
}

const feedbackBody = (courseId, lecturerId) => ({
  courseId, lecturerId, semester: 'Fall 2026',
  overallStars: 4, speedStars: 3, clarityStars: 4, interactionStars: 5, organizationStars: 4,
  comment: 'Good course',
});

async function createComplaint(overrides = {}) {
  const code = 'VB-TEST1234';
  const named = Boolean(overrides.reporterId);
  const result = await db.query(
    `INSERT INTO complaints (tracking_code_hash, category, subject, body, status, is_anonymous, reporter_id)
     VALUES ($1, 'other', 'Test complaint subject', 'Test complaint body text', $2, $3, $4) RETURNING id`,
    [hashTrackingCode(overrides.code || code), overrides.status || 'new', !named, overrides.reporterId || null]
  );
  return { id: result.rows[0].id, code: overrides.code || code };
}

module.exports = { app, agent, db, resetDb, createUser, login, seedCatalog, feedbackBody, createComplaint, password };
