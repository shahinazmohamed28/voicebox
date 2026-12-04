import { useI18n } from '../i18n';

/**
 * The sentence for one notification. The server stores only a type and a small
 * payload (complaint id, status code, count); the words are built here, in the
 * language the user has chosen, so nothing translated is ever stored.
 */
export default function NotificationText({ notification }) {
  const { t, statusLabel } = useI18n();
  const { type, payload = {} } = notification;
  if (type === 'complaint_reply') {
    return t('The dean replied to your complaint (status: {status}).', { status: statusLabel(payload.status) });
  }
  if (type === 'complaints_escalated') {
    return t('{count} complaint(s) need attention.', { count: payload.count });
  }
  return t('New notification');
}
