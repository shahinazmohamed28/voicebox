import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { useToast } from './Toast';
import { useNotifications } from '../hooks/useNotifications';

const LINKS = {
  student: [
    { to: '/feedback', label: 'Give Feedback' },
    { to: '/complaints', label: 'My Complaints' },
    { to: '/track', label: 'Track a Complaint' },
  ],
  lecturer: [{ to: '/dashboard', label: 'My Dashboard' }],
  ta: [{ to: '/dashboard', label: 'My Dashboard' }],
  dean: [{ to: '/dean', label: 'Complaints Inbox' }],
  admin: [{ to: '/admin', label: 'Admin Panel' }],
};

export function LogoMark({ size = 36 }) {
  return (
    <span className="logo-badge" style={size !== 36 ? { width: size, height: size } : undefined}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M18 20h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H30l-8 8v-8h-4a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4z" fill="#fff" opacity=".95" />
        <path d="M24 29c2-2.5 4-2.5 6 0s4 2.5 6 0 4-2.5 6 0" stroke="#6d5bf0" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d="M24 35c2-2.5 4-2.5 6 0s4 2.5 6 0 4-2.5 6 0" stroke="#06b6d4" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".6" />
      </svg>
    </span>
  );
}

const ROLE_LABELS = {
  admin: 'Admin',
  dean: 'Dean',
  lecturer: 'Lecturer',
  ta: 'Teaching Assistant',
  student: 'Student',
};

function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

/** AR / EN switch. The choice is remembered and flips the whole document to RTL. */
function LangToggle() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="lang-toggle" role="group" aria-label={t('Language')}>
      <button
        type="button"
        className={lang === 'en' ? 'active' : ''}
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        EN
      </button>
      <button
        type="button"
        className={lang === 'ar' ? 'active' : ''}
        aria-pressed={lang === 'ar'}
        onClick={() => setLang('ar')}
      >
        ع
      </button>
    </div>
  );
}

/** Sticky reminder until a self-registered account confirms its email address. */
function VerifyBanner({ user }) {
  const { t } = useI18n();
  const toast = useToast();
  const [devUrl, setDevUrl] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || user.email_verified !== false) return null;

  const resend = async () => {
    setBusy(true);
    try {
      const res = await api('/auth/resend-verification', { method: 'POST' });
      setDevUrl(res.devVerifyUrl || '');
      if (res.sent) toast.push(t('Activation email sent — check your inbox.'));
      else if (res.devVerifyUrl) toast.push(t('Activation email created (no provider configured).'));
      else toast.push(t('Email sending is not set up on this demo, so verification is not required.'));
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="verify-banner" role="status">
      <span>
        ✉️ <strong>{t('Your email is not verified yet.')}</strong>{' '}
        {user.mailEnabled
          ? t('Activate it so we can reach you about your account.')
          : t('Verification is optional and does not limit your access.')}
      </span>
      <span className="verify-actions">
        {devUrl && <a href={devUrl} target="_blank" rel="noreferrer">{t('Open the activation link')}</a>}
        {user.mailEnabled !== false && (
          <button type="button" className="btn btn-ghost" onClick={resend} disabled={busy}>
            {t('Resend activation email')}
          </button>
        )}
      </span>
    </div>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [panelOpen, setPanelOpen] = useState(false);
  const { notifications, unread, markRead } = useNotifications(user);

  const onLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <header className="navbar">
        <NavLink to="/" className="logo">
          <LogoMark />
          <span>VoiceBox</span>
        </NavLink>
        {user && (
          <nav className="nav-links" aria-label={t('Main')}>
            {LINKS[user.role]?.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? 'active' : '')}>
                {t(l.label)}
              </NavLink>
            ))}
          </nav>
        )}
        {user ? (
          <div className="nav-user">
            <LangToggle />
            <button className="bell" aria-label={t('Notifications')} onClick={() => setPanelOpen((v) => !v)}>
              🔔
              {unread > 0 && <span className="dot">{unread}</span>}
            </button>
            <span className="avatar">{initials(user.name)}</span>
            <span className="nav-username">{user.name}</span>
            <span className="role-chip">{t(ROLE_LABELS[user.role] || 'Student')}</span>
            <button className="btn btn-ghost" onClick={onLogout}>{t('Log out')}</button>
          </div>
        ) : (
          <div className="nav-user">
            <LangToggle />
            <NavLink to="/login">{t('Log in')}</NavLink>
          </div>
        )}
      </header>
      <VerifyBanner user={user} />
      {panelOpen && (
        <div className="notif-panel" role="dialog" aria-label={t('Notifications')}>
          {notifications.length === 0 && <div className="empty">{t('No notifications yet')}</div>}
          {notifications.map((n) => (
            <div key={n.id} className={`notif-item ${n.read_at ? '' : 'unread'}`}>
              {n.type === 'complaint_reply' && <>The dean replied to your complaint (status: {n.payload.status}).</>}
              {n.type === 'complaints_escalated' && <>{n.payload.count} complaint(s) need attention.</>}
              <small>{new Date(n.created_at).toLocaleString()}</small>
              {!n.read_at && (
                <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: 12, marginTop: 6 }} onClick={() => markRead(n.id)}>
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <main>{children}</main>
    </>
  );
}
