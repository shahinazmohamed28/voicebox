const bcrypt = require('bcryptjs');
const db = require('./db');
const config = require('./config');
const { hashTrackingCode } = require('./utils/tokens');

/** Realistic demo data. Idempotent-ish: aborts if users already exist. */
async function seed() {
  const existing = await db.query('SELECT count(*)::int AS n FROM users');
  if (existing.rows[0].n > 0) {
    console.log('users already exist, skipping seed');
    return;
  }
  const hash = (pw) => bcrypt.hashSync(pw, config.bcryptRounds);

  const users = await db.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES
      ('Admin User', 'admin@voicebox.dev', $1, 'admin'),
      ('Dean Mona', 'dean@voicebox.dev', $2, 'dean'),
      ('Dr. Ahmed Samy', 'lecturer@voicebox.dev', $3, 'lecturer'),
      ('Dr. Sara Ali', 'lecturer2@voicebox.dev', $3, 'lecturer'),
      ('Student One', 'student@voicebox.dev', $4, 'student'),
      ('Student Two', 'student2@voicebox.dev', $4, 'student'),
      ('Student Three', 'student3@voicebox.dev', $4, 'student')
     RETURNING id, email`,
    [hash('Admin123!'), hash('Dean1234!'), hash('Lecturer123!'), hash('Student123!')]
  );
  const idOf = (email) => users.rows.find((r) => r.email === email).id;

  const courses = await db.query(
    `INSERT INTO courses (code, name, semester) VALUES
      ('CS301', 'Database Systems', 'Fall 2026'),
      ('CS305', 'Web Engineering', 'Fall 2026'),
      ('CS210', 'Data Structures', 'Spring 2026'),
      ('CS410', 'Software Project', 'Fall 2026')
     RETURNING id, code`
  );
  const courseId = (code) => courses.rows.find((r) => r.code === code).id;

  await db.query(
    `INSERT INTO course_lecturers (course_id, lecturer_id) VALUES
      ($1,$5), ($2,$5), ($3,$6), ($4,$6)`,
    [courseId('CS301'), courseId('CS305'), courseId('CS210'), courseId('CS410'),
     idOf('lecturer@voicebox.dev'), idOf('lecturer2@voicebox.dev')]
  );

  // anonymous feedback rows (no student reference)
  await db.query(
    `INSERT INTO feedback (course_id, lecturer_id, semester, overall_stars, speed_stars, clarity_stars, interaction_stars, organization_stars, comment)
     VALUES
      ($1,$3,'Fall 2026',4,3,4,5,4,'المحاضرة كويسة بس الشرح سريع شوية'),
      ($1,$3,'Fall 2026',5,4,5,5,4,'Great explanation and very organized lectures'),
      ($2,$3,'Fall 2026',3,2,3,4,3,'الشرح بسرعة كبيرة والمادة مش واضحة'),
      ($2,$3,'Spring 2026',4,4,4,3,5,'Well structured, more interaction would help'),
      ($1,$3,'Spring 2026',3,3,3,3,3,'المحتوى كويس بس التنظيم محتاج يتحسن'),
      ($1,$3,'Spring 2026',2,1,2,3,2,'الدكتور بيشرح بسرعة جدا ومش بيسمح بالنقاش'),
      ($2,$3,'Spring 2026',5,4,5,4,5,'Clear slides and fair grading, best course this semester'),
      ($4,$6,'Fall 2026',4,4,3,4,4,'التفاعل كويس بس الأمثلة محتاجة تكون أوضح'),
      ($4,$6,'Fall 2026',3,3,3,2,3,'Needs more interaction and slower pace'),
      ($5,$6,'Fall 2026',5,5,5,5,4,'Excellent organization and very clear explanations')`,
    [courseId('CS301'), courseId('CS305'), idOf('lecturer@voicebox.dev'),
     courseId('CS210'), courseId('CS410'), idOf('lecturer2@voicebox.dev')]
  );

  // duplicate-prevention records (never linked to the rows above)
  await db.query(
    `INSERT INTO feedback_submissions (student_id, lecturer_id, course_id, semester) VALUES
      ($1,$4,$5,'Fall 2026'), ($2,$4,$5,'Fall 2026'), ($3,$4,$6,'Fall 2026'),
      ($1,$4,$6,'Spring 2026'), ($2,$4,$5,'Spring 2026'),
      ($1,$4,$5,'Spring 2026'), ($3,$4,$6,'Spring 2026'),
      ($1,$7,$8,'Fall 2026'), ($2,$7,$8,'Fall 2026'), ($3,$7,$9,'Fall 2026')`,
    [idOf('student@voicebox.dev'), idOf('student2@voicebox.dev'), idOf('student3@voicebox.dev'),
     idOf('lecturer@voicebox.dev'), courseId('CS301'), courseId('CS305'),
     idOf('lecturer2@voicebox.dev'), courseId('CS210'), courseId('CS410')]
  );

  // a demo complaint with a KNOWN tracking code for the defense demo: VB-DEMO1234
  const complaint = await db.query(
    `INSERT INTO complaints (tracking_code_hash, category, subject, body, course_id, lecturer_id, status)
     VALUES ($1, 'grading_unfairness', 'Unfair grading in CS301 midterm',
             'The midterm grading ignored the model answer we were given in class.', $2, $3, 'under_review')
     RETURNING id`,
    [hashTrackingCode('VB-DEMO1234'), courseId('CS301'), idOf('lecturer@voicebox.dev')]
  );
  await db.query('INSERT INTO complaint_owners (complaint_id, student_id) VALUES ($1,$2)', [
    complaint.rows[0].id, idOf('student@voicebox.dev'),
  ]);
  await db.query(
    `INSERT INTO complaint_responses (complaint_id, dean_id, message, new_status)
     VALUES ($1, $2, 'We are reviewing the midterm grading with the course instructor.', 'under_review')`,
    [complaint.rows[0].id, idOf('dean@voicebox.dev')]
  );

  // a few more complaints in other categories (older dates make the trend chart meaningful)
  const more = await db.query(
    `INSERT INTO complaints (tracking_code_hash, category, subject, body, lecturer_id, status, created_at, updated_at)
     VALUES
      ($1, 'inappropriate_conduct', 'Lecturer shouted at students', 'The lecturer repeatedly shouts at students who ask questions.', $4, 'resolved', now() - interval '21 days', now() - interval '14 days'),
      ($2, 'discrimination', 'Different rules for different students', 'Attendance rules are applied to some students and not others.', $4, 'under_review', now() - interval '10 days', now() - interval '3 days'),
      ($3, 'other', 'Lab equipment always broken', 'Half the machines in the CS210 lab do not work.', $5, 'new', now() - interval '2 days', now() - interval '2 days')
     RETURNING id`,
    [hashTrackingCode('VB-DEMO2000'), hashTrackingCode('VB-DEMO3000'), hashTrackingCode('VB-DEMO4000'),
     idOf('lecturer@voicebox.dev'), idOf('lecturer2@voicebox.dev')]
  );
  for (const [i, row] of more.rows.entries()) {
    await db.query('INSERT INTO complaint_owners (complaint_id, student_id) VALUES ($1,$2)', [
      row.id, idOf(['student@voicebox.dev', 'student2@voicebox.dev', 'student3@voicebox.dev'][i]),
    ]);
  }

  // pre-compute the weekly keyword summary so dashboards show it immediately
  const { computeIssueSummaries } = require('./jobs');
  await computeIssueSummaries();

  console.log('seed done. Demo complaint tracking code: VB-DEMO1234');
}

if (require.main === module) {
  const migrate = require('./migrate');
  migrate()
    .then(seed)
    .then(() => db.pool.end())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = seed;
