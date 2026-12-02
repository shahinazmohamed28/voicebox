import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login';

// minimal auth context stub: no network calls in this test
vi.mock('../auth', () => ({
  useAuth: () => ({ login: vi.fn() }),
}));

test('shows a client-side validation error for a short password', async () => {
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  );
  await userEvent.type(screen.getByLabelText(/email/i), 'student@voicebox.dev');
  await userEvent.type(screen.getByLabelText(/password/i), 'short');
  await userEvent.click(screen.getByRole('button', { name: /log in/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/at least 8 characters/i);
});
