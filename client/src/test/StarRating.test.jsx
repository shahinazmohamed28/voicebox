import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import StarRating from '../components/StarRating';

function Harness() {
  const [value, setValue] = useState(0);
  return <StarRating label="Overall rating" value={value} onChange={setValue} />;
}

test('renders five star options', () => {
  render(<Harness />);
  expect(screen.getAllByRole('radio')).toHaveLength(5);
});

test('clicking the fourth star selects 4 stars', async () => {
  render(<Harness />);
  await userEvent.click(screen.getByRole('radio', { name: '4 stars' }));
  expect(screen.getByRole('radio', { name: '4 stars' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radio', { name: '5 stars' })).toHaveAttribute('aria-checked', 'false');
});
