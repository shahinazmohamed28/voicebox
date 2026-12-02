import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useNotifications } from '../hooks/useNotifications';

const LINKS = {
  student: [
    { to: '/feedback', label: 'Give Feedback' },
    { to: '/complaints', label: 'My Complaints' },
    { to: '/track', label: 'Track a Complaint' },
  ],
  lecturer: [{ to: '/dashboard', label: 'My Dashboard' }],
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

function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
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
          <nav className="nav-links" aria-label="Main">
            {LINKS[user.role]?.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? 'active' : '')}>
                {l.label}
              </NavLink>
            ))}
          </nav>
        )}
        {user ? (
          <div className="nav-user">
            <button className="bell" aria-label="Notifications" onClick={() => setPanelOpen((v) => !v)}>
              🔔
              {unread > 0 && <span className="dot">{unread}</span>}
            </button>
            <span className="avatar">{initials(user.name)}</span>
            <span className="nav-username">{user.name}</span>
            <span className="role-chip">{user.role}</span>
            <button className="btn btn-ghost" onClick={onLogout}>Log out</button>
          </div>
        ) : (
          <div className="nav-user">
            <NavLink to="/login">Log in</NavLink>
          </div>
        )}
      </header>
      {panelOpen && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          {notifications.length === 0 && <div className="empty">No notifications yet</div>}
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
