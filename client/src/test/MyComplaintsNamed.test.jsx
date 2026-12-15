import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import MyComplaints from '../pages/MyComplaints';
import { I18nProvider } from '../i18n';
import { api } from '../api';

vi.mock('../api', () => ({ api: vi.fn() }));

vi.mock('../components/Toast', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

const courses = [
  { id: 1, code: 'CSC3212', name: 'Machine and Deep Learning', semester: 'Fall 2026', lecturers: [{ id: 7, name: 'Dr. Nour Adel' }] },
];

function mockApi() {
  api.mockImplementation((path) => {
    if (path === '/catalog/courses') return Promise.resolve({ data: courses });
    if (path === '/complaints') return Promise.resolve({ trackingCode: 'VB-ABC12345', warnings: [] });
    return Promise.resolve({ data: [] });
  });
}

function renderForm() {
  localStorage.setItem('vb_lang', 'en');
  return render(
    <MemoryRouter>
      <I18nProvider>
        <MyComplaints />
      </I18nProvider>
    </MemoryRouter>
  );
}

const subjectInput = () => document.querySelector('form.card input[type="text"]');
const bodyInput = () => document.querySelector('form.card textarea');
const selectWith = (text) => [...document.querySelectorAll('form.card select')].find((s) => s.textContent.includes(text));

async function fillAndSubmit(user) {
  await user.type(subjectInput(), 'Unfair grading on the midterm');
  await user.type(bodyInput(), 'The model answer was ignored when marking my paper.');
  await user.click(screen.getByRole('button', { name: 'Submit to the dean' }));
}

const complaintCall = () => api.mock.calls.find(([path]) => path === '/complaints');

beforeEach(() => {
  api.mockReset();
  mockApi();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

test('a named complaint to the dean posts anonymous=false and names the dean as the reader', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderForm();

  await user.click(screen.getByRole('button', { name: 'In my name 🙋' }));
  await fillAndSubmit(user);

  await waitFor(() => expect(complaintCall()).toBeTruthy());
  const formData = complaintCall()[1].formData;
  expect(formData.get('anonymous')).toBe('false');
  expect(formData.get('recipient')).toBe('dean');
  expect(confirm.mock.calls[0][0]).toMatch(/shown to the dean/);
  expect(await screen.findByText('VB-ABC12345')).toBeInTheDocument();
});

test('a named complaint to a doctor says the doctor sees the identity and posts that doctor', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderForm();

  await waitFor(() => expect(selectWith('CSC3212')).toBeTruthy());
  await user.selectOptions(selectWith('CSC3212'), '1');
  await user.click(screen.getByRole('button', { name: 'A doctor 👨‍🏫' }));
  await user.selectOptions(selectWith('Dr. Nour Adel'), '7');
  await user.click(screen.getByRole('button', { name: 'In my name 🙋' }));

  expect(screen.getByText('The doctor this complaint is sent to will see your name, email and university ID. The dean will not.')).toBeInTheDocument();

  await user.type(subjectInput(), 'Unfair grading on the midterm');
  await user.type(bodyInput(), 'The model answer was ignored when marking my paper.');
  await user.click(screen.getByRole('button', { name: 'Send to the doctor' }));

  await waitFor(() => expect(complaintCall()).toBeTruthy());
  const formData = complaintCall()[1].formData;
  expect(formData.get('anonymous')).toBe('false');
  expect(formData.get('recipient')).toBe('lecturer');
  expect(formData.get('recipientId')).toBe('7');
  expect(confirm.mock.calls[0][0]).toMatch(/shown to the doctor this complaint is sent to/);
  expect(await screen.findByText(/read the doctor's replies/)).toBeInTheDocument();
});

test('a dismissed confirmation sends nothing', async () => {
  const user = userEvent.setup();
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  renderForm();

  await user.click(screen.getByRole('button', { name: 'In my name 🙋' }));
  await fillAndSubmit(user);

  expect(complaintCall()).toBeFalsy();
});
