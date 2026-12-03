-- 004: teaching assistants.
--
-- Adds the 'ta' role and records whether a course assignment is a lecturer or a
-- TA. A TA sees the same read-only dashboard as a lecturer (averages and
-- anonymous comments) for the courses they are assigned to; nothing here touches
-- the anonymity model, which has no link from a feedback or complaint row to the
-- student who wrote it.

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'users'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('student','lecturer','ta','dean','admin'));

ALTER TABLE course_lecturers ADD COLUMN IF NOT EXISTS staff_role TEXT NOT NULL DEFAULT 'lecturer';
ALTER TABLE course_lecturers DROP CONSTRAINT IF EXISTS course_lecturers_staff_role_check;
ALTER TABLE course_lecturers ADD CONSTRAINT course_lecturers_staff_role_check
  CHECK (staff_role IN ('lecturer','ta'));
