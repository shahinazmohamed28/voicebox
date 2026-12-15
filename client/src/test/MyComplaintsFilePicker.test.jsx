import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import MyComplaints from '../pages/MyComplaints';
import { I18nProvider } from '../i18n';

vi.mock('../api', () => ({
  api: vi.fn(() => Promise.resolve({ data: [] })),
}));

vi.mock('../components/Toast', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

function renderComplaintForm(language) {
  localStorage.setItem('vb_lang', language);
  return render(
    <MemoryRouter>
      <I18nProvider>
        <MyComplaints />
      </I18nProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.dir = 'ltr';
});

test('choosing, replacing and clearing evidence keeps the accepted file types', async () => {
  const user = userEvent.setup();
  renderComplaintForm('en');

  const input = document.querySelector('input[type="file"]');
  expect(input).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp,application/pdf');
  expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();

  const pickerClick = vi.spyOn(input, 'click');
  await user.click(screen.getByRole('button', { name: 'Choose file' }));
  expect(pickerClick).toHaveBeenCalledTimes(1);

  await user.upload(input, new File(['proof'], 'proof.pdf', { type: 'application/pdf' }));
  expect(screen.getByText('proof.pdf')).toBeInTheDocument();

  await user.upload(input, new File(['updated'], 'updated.png', { type: 'image/png' }));
  expect(screen.getByText('updated.png')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Remove file' }));
  expect(screen.getByText('No file selected')).toBeInTheDocument();
  expect(input.files).toHaveLength(0);
});

test('Arabic picker labels follow the app language and page direction', async () => {
  renderComplaintForm('ar');

  expect(await screen.findByRole('button', { name: 'اختاري ملفًا' })).toBeInTheDocument();
  expect(screen.getByText('لم يتم اختيار أي ملف')).toBeInTheDocument();
  await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
});
