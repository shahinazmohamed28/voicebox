import { render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n';
import NotificationText from '../components/NotificationText';

function renderIn(lang, notification) {
  localStorage.setItem('vb_lang', lang);
  return render(
    <I18nProvider>
      <NotificationText notification={notification} />
    </I18nProvider>
  );
}

test('a dean reply reads in Arabic with the Arabic status name', () => {
  renderIn('ar', { type: 'complaint_reply', payload: { complaintId: 1, status: 'under_review' } });
  expect(screen.getByText('ردّ العميد على شكواك (الحالة: قيد المراجعة).')).toBeInTheDocument();
});

test('the same notification reads in English in the English UI', () => {
  renderIn('en', { type: 'complaint_reply', payload: { complaintId: 1, status: 'resolved' } });
  expect(screen.getByText('The dean replied to your complaint (status: resolved).')).toBeInTheDocument();
});
