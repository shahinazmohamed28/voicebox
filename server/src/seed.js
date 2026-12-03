const bcrypt = require('bcryptjs');
const db = require('./db');
const config = require('./config');
const logger = require('./logger');
const { hashTrackingCode } = require('./utils/tokens');

/**
 * SEED_PROFILE=hosted builds the public demo:
 * - fictional staff, TA and student names (no real course roster),
 * - no documented passwords: every password comes from an env var,
 * - ratings and complaints are labelled as sample data.
 * The default profile is the private one she runs locally and keeps the real roster.
 */
const HOSTED = process.env.SEED_PROFILE === 'hosted';
const HOSTED_DOMAIN = 'example.com';
const HOSTED_LECTURERS = [
  'Dr. Nour Adel', 'Dr. Hany Samir', 'Dr. Salma Fouad', 'Dr. Tarek Zaki',
  'Dr. Rania Kamal', 'Dr. Sherif Amin', 'Dr. Dalia Nabil',
];

function seedPassword(envName, localDefault) {
  const value = process.env[envName];
  if (value && value.length >= 8) return value;
  if (HOSTED) {
    throw new Error(
      `SEED_PROFILE=hosted needs ${envName} (8+ characters): the public demo must not carry a documented password.`
    );
  }
  return localDefault;
}

/**
 * Demo data for a Web Engineering course project. Large enough that every
 * dashboard looks like a real semester: 8 staff accounts, 19 teaching
 * assistants, 14 students, 6 courses, ~90 anonymous ratings and 15 complaints.
 *
 * Deterministic: the same numbers every run, so screenshots and the defence
 * demo look the same.
 *
 * `npm run seed` skips a database that already has users. `npm run seed:reset`
 * wipes the demo tables and rebuilds everything from scratch.
 */

// Tiny deterministic PRNG (mulberry32) - no dependency, no surprises.
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261203);
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => min + Math.floor(rand() * (max - min + 1));

const STUDENTS = [
  'Yara Mostafa', 'Omar Khaled', 'Salma Adel', 'Ahmed Nabil', 'Nour Hassan',
  'Mohamed Tarek', 'Habiba Youssef', 'Ali Gamal', 'Mariam Fathy', 'Hassan Ibrahim',
  'Dina Sherif', 'Karim Fouad', 'Aya Mahmoud', 'Youssef Ragab',
];

// Lecturers. The first three keep the demo logins that already existed.
const LECTURERS = [
  { key: 'noha', name: 'Dr. Noha', email: 'lecturer@voicebox.dev' },
  { key: 'heba', name: 'Dr. Heba', email: 'lecturer2@voicebox.dev' },
  { key: 'sondos', name: 'Dr. Sondos', email: 'lecturer3@voicebox.dev' },
  { key: 'sherif', name: 'Dr. Sherif', email: 'lecturer4@voicebox.dev' },
  { key: 'asmaa', name: 'Dr. Asmaa', email: 'lecturer5@voicebox.dev' },
  { key: 'rami', name: 'Dr. Rami', email: 'lecturer6@voicebox.dev' },
  { key: 'ayman', name: 'Dr. Ayman', email: 'lecturer7@voicebox.dev' },
];

// Courses with their teaching team. TAs are assigned per course.
const COURSES = [
  {
    code: 'CSC3212', name: 'Machine and Deep Learning', semester: 'Fall 2026',
    lecturers: ['noha'],
    tas: ['Ahmed Yehia', 'Asmaa', 'Amany', 'Esraa', 'Reem'],
  },
  {
    code: 'CSC3201', name: 'Software Engineering', semester: 'Fall 2026',
    lecturers: ['heba'],
    tas: ['Nada Ibrahim', 'Kareem Ashraf'],
  },
  {
    code: 'CSC3104', name: 'Intro to Cyber Security', semester: 'Fall 2026',
    lecturers: ['sondos'],
    tas: ['Khaled', 'Shahd', 'Omnia', 'Habiba', 'Yehia'],
  },
  {
    code: 'CSC3101', name: 'Web and Network Programming', semester: 'Fall 2026',
    lecturers: ['sherif', 'asmaa'],
    tas: ['Mohamed Adel', 'Ghalous', 'Ahmed Yehia', 'Mohamed Ayman'],
  },
  {
    code: 'INF3101', name: 'Intro to Big Data', semester: 'Fall 2026',
    lecturers: ['rami'],
    tas: ['Salma Hossam', 'Tarek Nabil'],
  },
  {
    code: 'CSC4041', name: 'Systems Programming', semester: 'Fall 2026',
    lecturers: ['ayman'],
    tas: ['Mostafa Zaki', 'Hager Samir'],
  },
];

const COMMENTS = [
  'المحاضرة كويسة بس الشرح سريع شوية',
  'Great explanation and very organized lectures',
  'الشرح بسرعة كبيرة والمادة مش واضحة',
  'Well structured, more interaction would help',
  'المحتوى كويس بس التنظيم محتاج يتحسن',
  'الدكتور بيشرح بسرعة جدا ومش بيسمح بالنقاش',
  'Clear slides and fair grading, best course this semester',
  'التفاعل كويس بس الأمثلة محتاجة تكون أوضح',
  'Needs more interaction and slower pace',
  'Excellent organization and very clear explanations',
  'الامتحانات عادلة والتصحيح واضح',
  'The labs are useful but the material moves fast',
  'المادة صعبة بس الشرح بيخليها مفهومة',
  'Recording the lectures would help a lot',
  'التنظيم ممتاز والواجبات واضحة من الأول',
  'More real examples from industry please',
  'الشرح ممتاز والمحاضرة بتفاعل معانا',
  'Sometimes the slides are too crowded to read',
  'أفضل مادة في الترم، شكرا يا دكتور',
  'Grading feedback comes late in the semester',
];

// Complaints are anonymous. The course is a label for the dean; it is never a
// delivery target, and the lecturer on the row is the course's first lecturer.
const COMPLAINTS = [
  { category: 'grading_unfairness', subject: 'Unfair grading in the CSC3201 midterm', body: 'The midterm grading ignored the model answer we were given in class.', course: 'CSC3201', status: 'under_review', daysAgo: 12 },
  { category: 'inappropriate_conduct', subject: 'Shouting at students who ask questions', body: 'A lecturer repeatedly shouts at students who ask questions in the lab.', status: 'resolved', daysAgo: 41 },
  { category: 'discrimination', subject: 'Different rules for different students', body: 'Attendance rules are applied to some students and not others in the same section.', status: 'under_review', daysAgo: 25 },
  { category: 'other', subject: 'Lab equipment always broken', body: 'Half the machines in the lab do not work and the TA has no replacement plan.', course: 'CSC4041', status: 'new', daysAgo: 3 },
  { category: 'grading_unfairness', subject: 'Project marks missing', body: 'My project marks never appeared on the portal although I submitted before the deadline.', course: 'CSC3201', status: 'new', daysAgo: 6 },
  { category: 'other', subject: 'Lecture hall too crowded', body: 'There are more students than seats in the lecture, some sit on the floor.', course: 'CSC3101', status: 'under_review', daysAgo: 15 },
  { category: 'inappropriate_conduct', subject: 'Comments about appearance', body: 'A lecturer makes personal comments about students appearance during lectures.', status: 'new', daysAgo: 2 },
  { category: 'grading_unfairness', subject: 'Exam grades changed without notice', body: 'Grades on the portal changed twice after the results were announced.', course: 'CSC3104', status: 'resolved', daysAgo: 55 },
  { category: 'other', subject: 'No slides uploaded before lectures', body: 'Slides are only uploaded after the lecture, which makes preparation impossible.', course: 'CSC3212', status: 'under_review', daysAgo: 9 },
  { category: 'discrimination', subject: 'Group assignment formed unfairly', body: 'Groups were formed by favouritism, some students were left without a team.', course: 'CSC3101', status: 'new', daysAgo: 4 },
  { category: 'other', subject: 'Wi-Fi unusable in the lab', body: 'The lab Wi-Fi disconnects every few minutes and we cannot submit work.', course: 'INF3101', status: 'new', daysAgo: 1 },
  { category: 'grading_unfairness', subject: 'Oral exam marks not explained', body: 'No rubric was shared for the oral exam and marks were very different between students.', course: 'CSC4041', status: 'under_review', daysAgo: 18 },
  { category: 'inappropriate_conduct', subject: 'Lecturer arrives late every week', body: 'The lecturer arrives 30 minutes late every week and the lecture is cut short.', course: 'CSC3104', status: 'resolved', daysAgo: 70 },
  { category: 'other', subject: 'Library has no copies of the textbook', body: 'The textbook is required but the library has only two copies for the whole class.', course: 'CSC3212', status: 'new', daysAgo: 7 },
  { category: 'discrimination', subject: 'Marks deducted for absence not in the policy', body: 'Marks were deducted for absence even though the published policy does not say so.', course: 'INF3101', status: 'under_review', daysAgo: 30 },
];

const TABLES = `notifications, complaint_responses, complaints,
  feedback_submissions, feedback, course_lecturers, courses, issue_summaries,
  refresh_tokens, email_verifications, users`;

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
// Khaled gets the friendly demo address; everyone else is firstname.lastname@.
const taEmail = (name) =>
  HOSTED ? `${slug(name)}@${HOSTED_DOMAIN}` : name === 'Khaled' ? 'ta@voicebox.dev' : `${slug(name)}@voicebox.dev`;

async function seed({ reset = false } = {}) {
  const existing = await db.query('SELECT count(*)::int AS n FROM users');
  if (existing.rows[0].n > 0) {
    if (!reset) {
      logger.info('users already exist, skipping seed');
      console.log('Database already has users, so nothing was seeded.');
      console.log('To rebuild the demo data: npm run seed:reset');
      return;
    }
    await db.query(`TRUNCATE ${TABLES} RESTART IDENTITY CASCADE`);
    logger.info('demo tables truncated before reseeding');
  }

  const hash = (pw) => bcrypt.hashSync(pw, config.bcryptRounds);

  // ---- staff ----
  const staffRows = [
    { name: HOSTED ? 'System Administrator' : 'Admin User', email: HOSTED ? `admin@${HOSTED_DOMAIN}` : 'admin@voicebox.dev', role: 'admin', password: seedPassword('SEED_ADMIN_PASSWORD', 'Admin123!') },
    { name: HOSTED ? 'Dean of Students' : 'Dean Mona', email: HOSTED ? `dean@${HOSTED_DOMAIN}` : 'dean@voicebox.dev', role: 'dean', password: seedPassword('SEED_DEAN_PASSWORD', 'Dean1234!') },
    ...LECTURERS.map((l, i) => ({
      name: HOSTED ? HOSTED_LECTURERS[i] : l.name,
      email: HOSTED ? `lecturer${i + 1}@${HOSTED_DOMAIN}` : l.email,
      role: 'lecturer',
      password: seedPassword('SEED_LECTURER_PASSWORD', 'Lecturer123!'),
    })),
  ];
  const staff = await db.query(
    `INSERT INTO users (name, email, password_hash, role, email_verified)
     SELECT name, email, password_hash, role, true
     FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS t(name, email, password_hash, role)
     RETURNING id, email`,
    [staffRows.map((s) => s.name), staffRows.map((s) => s.email), staffRows.map((s) => hash(s.password)), staffRows.map((s) => s.role)]
  );
  const idOf = (email) => staff.rows.find((r) => r.email === email).id;
  const lecturerEmail = (i) => (HOSTED ? `lecturer${i + 1}@${HOSTED_DOMAIN}` : LECTURERS[i].email);
  const lecturerId = (key) => idOf(lecturerEmail(LECTURERS.findIndex((l) => l.key === key)));

  // ---- teaching assistants: one account per unique TA name ----
  const realTaNames = [...new Set(COURSES.flatMap((c) => c.tas))];
  const taNames = HOSTED ? realTaNames.map((_, i) => `Teaching Assistant ${i + 1}`) : realTaNames;
  const taRows = await db.query(
    `INSERT INTO users (name, email, password_hash, role, email_verified)
     SELECT name, email, $1, 'ta', true
     FROM unnest($2::text[], $3::text[]) AS t(name, email)
     RETURNING id, email`,
    [
      hash(seedPassword('SEED_TA_PASSWORD', 'Teaching123!')),
      taNames,
      taNames.map(taEmail),
    ]
  );
  const taIdOf = (name) => {
    // Hosted profile renames every TA, so look the account up by position in the roster.
    const accountName = HOSTED ? taNames[realTaNames.indexOf(name)] : name;
    return taRows.rows.find((r) => r.email === taEmail(accountName)).id;
  };

  // ---- students ----
  const studentRows = await db.query(
    `INSERT INTO users (name, email, password_hash, role, email_verified, university_id)
     SELECT name, email, $1, 'student', true, university_id
     FROM unnest($2::text[], $3::text[], $4::text[]) AS t(name, email, university_id)
     RETURNING id, email`,
    [
      hash(seedPassword('SEED_STUDENT_PASSWORD', 'Student123!')),
      HOSTED ? STUDENTS.map((_, i) => `Student ${i + 1}`) : STUDENTS,
      STUDENTS.map((_, i) => (HOSTED ? `student${i + 1}@${HOSTED_DOMAIN}` : i === 0 ? 'student@voicebox.dev' : `student${i + 1}@voicebox.dev`)),
      STUDENTS.map((_, i) => `6924000${String(i + 1).padStart(2, '0')}`),
    ]
  );
  const studentIds = studentRows.rows.map((r) => r.id);

  // ---- courses, lecturers and TAs ----
  const courseRows = await db.query(
    `INSERT INTO courses (code, name, semester)
     SELECT code, name, semester FROM unnest($1::text[], $2::text[], $3::text[]) AS t(code, name, semester)
     RETURNING id, code`,
    [COURSES.map((c) => c.code), COURSES.map((c) => c.name), COURSES.map((c) => c.semester)]
  );
  const courseId = (code) => courseRows.rows.find((r) => r.code === code).id;

  for (const course of COURSES) {
    for (const key of course.lecturers) {
      await db.query(
        "INSERT INTO course_lecturers (course_id, lecturer_id, staff_role) VALUES ($1,$2,'lecturer') ON CONFLICT DO NOTHING",
        [courseId(course.code), lecturerId(key)]
      );
    }
    for (const ta of course.tas) {
      await db.query(
        "INSERT INTO course_lecturers (course_id, lecturer_id, staff_role) VALUES ($1,$2,'ta') ON CONFLICT DO NOTHING",
        [courseId(course.code), taIdOf(ta)]
      );
    }
  }

  // ---- anonymous feedback: no student reference anywhere in these rows ----
  // Two semesters per course so the trend chart has a line.
  const submitted = new Set();
  // The demo student account stays free of seeded submissions so it can submit live in a demo.
  const submitters = studentIds.slice(1);
  let feedbackCount = 0;
  for (const course of COURSES) {
    const lecturer = lecturerId(course.lecturers[0]);
    for (const semester of ['Spring 2026', 'Fall 2026']) {
      const rows = between(6, 10);
      for (let i = 0; i < rows; i += 1) {
        const base = between(2, 5);
        const star = () => Math.max(1, Math.min(5, base + between(-1, 1)));
        const dayOffset = between(1, 120);
        const created = new Date(Date.now() - dayOffset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        await db.query(
          `INSERT INTO feedback (course_id, lecturer_id, semester, overall_stars, speed_stars,
             clarity_stars, interaction_stars, organization_stars, comment, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [courseId(course.code), lecturer, semester, star(), star(), star(), star(), star(), pick(COMMENTS), created]
        );
        feedbackCount += 1;

        // duplicate-prevention record only: (student, lecturer, course, semester) unique
        const student = submitters[(feedbackCount + i) % submitters.length];
        const key = `${student}|${lecturer}|${courseId(course.code)}|${semester}`;
        if (!submitted.has(key)) {
          submitted.add(key);
          await db.query(
            'INSERT INTO feedback_submissions (student_id, lecturer_id, course_id, semester, created_at) VALUES ($1,$2,$3,$4,$5)',
            [student, lecturer, courseId(course.code), semester, created]
          );
        }
      }
    }
  }

  // ---- complaints: mostly anonymous, a few filed in the student's name ----
  const demoCodes = ['VB-DEMO1234', 'VB-DEMO2000', 'VB-DEMO3000', 'VB-DEMO4000'];
  let complaintNo = 0;
  for (const c of COMPLAINTS) {
    const code = demoCodes[complaintNo] || `VB-DEMO9${String(complaintNo).padStart(3, '0')}`;
    complaintNo += 1;
    const course = c.course ? COURSES.find((x) => x.code === c.course) : null;
    const created = new Date(Date.now() - c.daysAgo * 24 * 60 * 60 * 1000);
    const updated = new Date(created.getTime() + between(1, 4) * 24 * 60 * 60 * 1000);
    // Every fourth complaint is filed in the student's name, the rest are anonymous.
    const anonymous = complaintNo % 4 !== 0;
    const reporter = anonymous ? null : studentIds[complaintNo % studentIds.length];
    const row = await db.query(
      `INSERT INTO complaints (tracking_code_hash, category, subject, body, course_id, lecturer_id,
                               status, escalated, created_at, updated_at, is_anonymous, reporter_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [hashTrackingCode(code), c.category, HOSTED ? `[Sample] ${c.subject}` : c.subject, c.body,
        course ? courseId(course.code) : null,
        course ? lecturerId(course.lecturers[0]) : null,
        c.status, c.status === 'new' && c.daysAgo > config.staleComplaintDays, created, updated,
        anonymous, reporter]
    );
    if (c.status !== 'new') {
      await db.query(
        `INSERT INTO complaint_responses (complaint_id, dean_id, message, new_status, created_at)
         VALUES ($1,$2,$3,$4,$5)`,
        [row.rows[0].id, idOf(HOSTED ? `dean@${HOSTED_DOMAIN}` : 'dean@voicebox.dev'),
          c.status === 'resolved'
            ? 'We reviewed the case with the course instructor and applied the published policy.'
            : 'We are reviewing the case with the course instructor and will follow up.',
          c.status, updated]
      );
    }
  }

  // one notification so the bell is not empty on first login (named complaints only)
  const namedComplaint = await db.query(
    'SELECT id FROM complaints WHERE reporter_id IS NOT NULL ORDER BY id LIMIT 1'
  );
  if (namedComplaint.rowCount > 0) {
    await db.query(
      `INSERT INTO notifications (user_id, type, payload) VALUES ($1, 'complaint_reply', $2)`,
      [studentIds[0], JSON.stringify({ complaintId: namedComplaint.rows[0].id, status: 'under_review' })]
    );
  }

  const { computeIssueSummaries } = require('./jobs');
  await computeIssueSummaries();

  logger.info(
    { users: staff.rowCount + taRows.rowCount + studentIds.length, courses: COURSES.length, tas: taNames.length, feedbackCount },
    'seed done'
  );
  console.log(`seed done. ${staff.rowCount} staff, ${taNames.length} teaching assistants, ${studentIds.length} students, ${COURSES.length} courses, ${feedbackCount} anonymous ratings.`);
  console.log('Demo complaint tracking codes: VB-DEMO1234 / VB-DEMO2000 / VB-DEMO3000 / VB-DEMO4000');
  console.log('Logins: admin@voicebox.dev Admin123! | dean@voicebox.dev Dean1234! | lecturer@voicebox.dev Lecturer123! | ta@voicebox.dev Teaching123! | student@voicebox.dev Student123!');
}

if (require.main === module) {
  const migrate = require('./migrate');
  migrate()
    .then(() => seed({ reset: process.argv.includes('--reset') }))
    .then(() => db.pool.end())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = seed;
