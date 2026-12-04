import { errorMessage } from '../errors';

test('known API error codes read in Arabic and English', () => {
  expect(errorMessage('BAD_CREDENTIALS', 'Wrong email or password', 'ar')).toBe('البريد الإلكتروني أو كلمة المرور غير صحيحة');
  expect(errorMessage('BAD_CREDENTIALS', 'Wrong email or password', 'en')).toBe('Wrong email or password');
  expect(errorMessage('DUPLICATE', 'You already submitted feedback for this course and lecturer', 'ar')).toMatch(/سبق/);
  expect(errorMessage('DUPLICATE', 'Course code already exists', 'ar')).toBe('رمز المادة موجود بالفعل');
  expect(errorMessage('PROFANITY', 'x', 'ar')).toMatch(/ألفاظ/);
  expect(errorMessage('RATE_LIMITED', 'x', 'ar')).toMatch(/محاولات/);
  expect(errorMessage('FORBIDDEN', 'x', 'ar')).toMatch(/صلاحية/);
});

test('validation messages are translated, with a safe Arabic default', () => {
  expect(errorMessage('VALIDATION_FAILED', 'University ID must be 9 digits', 'ar')).toBe('الرقم الجامعي يجب أن يكون 9 أرقام');
  expect(errorMessage('VALIDATION_FAILED', 'Something new', 'ar')).toMatch(/غير صحيحة/);
  expect(errorMessage('VALIDATION_FAILED', 'Something new', 'en')).toBe('Something new');
});

test('an unknown code keeps the server message', () => {
  expect(errorMessage('BRAND_NEW_CODE', 'The server said this', 'ar')).toBe('The server said this');
  expect(errorMessage('BRAND_NEW_CODE', 'The server said this', 'en')).toBe('The server said this');
});
