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
          <span className="logo-badge">🎓</span>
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
            <span>{user.name}</span>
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
