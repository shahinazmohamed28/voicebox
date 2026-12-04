import { findIdentityHint } from '../identityHint';
import { errorMessage } from '../errors';

test('live hint flags IDs, emails and phones, in Arabic digits too', () => {
  expect(findIdentityHint('my id is 692400001')).toBe('identifier');
  expect(findIdentityHint('رقمي ٦٩٢٤٠٠٠٠١')).toBe('identifier');
  expect(findIdentityHint('mail me at a@b.com')).toBe('identifier');
  expect(findIdentityHint('call 01012345678')).toBe('identifier');
});

test('live hint flags a name phrase but not ordinary text', () => {
  expect(findIdentityHint('My name is Yara')).toBe('name');
  expect(findIdentityHint('أنا اسمي يارا')).toBe('name');
  expect(findIdentityHint('The grading was unfair on 12 March')).toBeNull();
  expect(findIdentityHint('')).toBeNull();
});

test('the identity error reads in Arabic and English', () => {
  expect(errorMessage('IDENTITY_IN_TEXT', 'x', 'ar')).toMatch(/هويتك/);
  expect(errorMessage('IDENTITY_IN_TEXT', 'x', 'en')).toMatch(/identify you/);
});
