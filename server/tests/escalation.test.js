const { db, resetDb, createUser, createComplaint } = require('./helpers');
const config = require('../src/config');
const { escalateStaleComplaints } = require('../src/jobs');

beforeEach(resetDb);
afterAll(() => db.pool.end());

const ageComplaint = (id, days) =>
  db.query("UPDATE complaints SET created_at = now() - interval '1 day' * $1 WHERE id = $2", [days, id]);

const escalated = async (id) => (await db.query('SELECT escalated FROM complaints WHERE id = $1', [id])).rows[0].escalated;
const escalationNotifs = async () =>
  (await db.query("SELECT count(*)::int AS n FROM notifications WHERE type = 'complaints_escalated'")).rows[0].n;

/**
 * Escalation is the dean's reminder list: a complaint that is still new after
 * the window is flagged and the dean is notified. A complaint addressed to a
 * doctor is not the dean's to open, so it must never be escalated.
 */
describe('stale complaint escalation', () => {
  test('a stale complaint addressed to the dean is escalated and the dean is notified', async () => {
    await createUser('dean', 'd@voicebox.dev');
    const { id } = await createComplaint({ status: 'new' });
    await ageComplaint(id, config.staleComplaintDays + 1);

    await escalateStaleComplaints();

    expect(await escalated(id)).toBe(true);
    expect(await escalationNotifs()).toBe(1);
  });

  test('a stale complaint addressed to a doctor is left alone', async () => {
    await createUser('dean', 'd@voicebox.dev');
    const lecturerId = await createUser('lecturer', 'l@voicebox.dev');
    const { id } = await createComplaint({ status: 'new' });
    await db.query("UPDATE complaints SET recipient_type = 'lecturer', recipient_id = $1 WHERE id = $2", [lecturerId, id]);
    await ageComplaint(id, config.staleComplaintDays + 1);

    await escalateStaleComplaints();

    expect(await escalated(id)).toBe(false);
    expect(await escalationNotifs()).toBe(0);
  });

  test('a fresh dean complaint is not escalated yet', async () => {
    await createUser('dean', 'd@voicebox.dev');
    const { id } = await createComplaint({ status: 'new' });

    await escalateStaleComplaints();

    expect(await escalated(id)).toBe(false);
    expect(await escalationNotifs()).toBe(0);
  });
});
