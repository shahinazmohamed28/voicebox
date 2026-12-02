import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute';

const mockAuth = { user: null, loading: false };
vi.mock('../auth', () => ({ useAuth: () => mockAuth }));

test('redirects unauthenticated users to /login', () => {
  mockAuth.user = null;
  mockAuth.loading = false;
  render(
    <MemoryRouter initialEntries={['/secret']}>
      <Routes>
        <Route path="/secret" element={<ProtectedRoute roles={['admin']}><div>secret content</div></ProtectedRoute>} />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>
  );
  expect(screen.getByText('login page')).toBeInTheDocument();
  expect(screen.queryByText('secret content')).not.toBeInTheDocument();
});

test('blocks a user whose role is not allowed', () => {
  mockAuth.user = { id: 1, name: 'Stu', role: 'student' };
  render(
    <MemoryRouter initialEntries={['/secret']}>
      <Routes>
        <Route path="/secret" element={<ProtectedRoute roles={['admin']}><div>secret content</div></ProtectedRoute>} />
        <Route path="/" element={<div>home page</div>} />
      </Routes>
    </MemoryRouter>
  );
  expect(screen.getByText('home page')).toBeInTheDocument();
  mockAuth.user = null;
});
