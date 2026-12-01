import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { GLOBAL_SIDEBAR, PROJECT_SIDEBAR, findSection, getPageMeta } from "../../config/navigation";
import { ProjectProvider, useProject } from "../../context/ProjectContext";
import { useAuth } from "../../context/AuthContext";
import { StatusBadge, formatDate } from "../../components/ui";
import Icon from "../../components/Icons";
import auraLogo from "../../assets/aura_v2.png";
import "./Dashboard.css";

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

function Shell() {
  const { user, data, settings, selectedProject, setSelectedProject, projectProgress, error, clearError, remote, actions } =
    useProject();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const userMenuRef = useRef(null);

  const [, , sectionId, viewId] = pathname.split("/");
  const section = findSection(sectionId);

  const { logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  // close the mobile sidebar + user menu whenever the page changes
  useEffect(() => {
    setMenuOpen(false);
    setUserMenu(false);
  }, [pathname]);

  // close the user menu when clicking anywhere else or pressing Escape
  useEffect(() => {
    if (!userMenu) return undefined;
    const onClick = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenu(false);
    };
    const onKey = (e) => e.key === "Escape" && setUserMenu(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [userMenu]);

  // Allow keyboard users to dismiss mobile navigation.
  useEffect(() => {
    if (!menuOpen) return undefined;

    const onKey = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const unread = data?.notifications
    ? data.notifications.filter((n) => !n.read && settings?.notify?.[n.category] !== false).length
    : 0;

  const unresolvedFeedback = (data?.feedback || []).filter(
    (f) => !f.archived && f.status !== "Resolved" && f.status !== "Closed"
  ).length;
  const badges = { unresolvedFeedback };

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setLogoutError(
        err.message || "Unable to sign out. Please try again."
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const leaveProject = () => {
    setSelectedProject(null);
    navigate("/dashboard/overview");
  };

  const sidebar = selectedProject ? PROJECT_SIDEBAR : GLOBAL_SIDEBAR;

  // Sub-tabs of the current page (hidden when a project page is opened without a project)
  const pageMeta = getPageMeta(sectionId, viewId, Boolean(selectedProject));

  const subTabs =
    pageMeta?.tabs?.length ? pageMeta.tabs : null;

  const progress = selectedProject ? projectProgress(selectedProject) : 0;

  return (
    <div className={`dash ${settings?.compact ? "compact" : ""} ${collapsed ? "collapsed" : ""}`} data-theme={settings?.theme}>
      <aside className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Navigation" id="workspace-navigation">
        <Link to="/dashboard/overview" className="sidebar-brand" aria-label="AURA home">
          <img src={auraLogo} alt="AURA Logo" className="brand-logo" />
        </Link>

        <nav>
          {sidebar.map((group) => (
            <div key={group.heading} className="nav-block">
              <div className="nav-group">{group.heading}</div>
              {group.items.map((item) => {
                const active = item.match(sectionId, viewId);
                const count = item.badge ? badges[item.badge] : 0;
                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    className={`nav-head ${active ? "active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon name={item.icon} size={20} />
                    <span className="nav-label">{item.label}</span>
                    {count > 0 && <span className="nav-badge">{count}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-user">
          <span className="avatar">{initials(user?.fullName)}</span>
          <span className="sidebar-user-info">
            <span className="sidebar-user-name">{user?.fullName}</span>
            <small>{user?.email || user?.course}</small>
          </span>
        </div>
      </aside>

      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}

      <div className="dash-main">
        <header className="topbar">
          <button
            className="hamburger"
            onClick={() => (window.innerWidth <= 900 ? setMenuOpen(true) : setCollapsed((c) => !c))}
            aria-label="Open menu"
            aria-controls="workspace-navigation"
            aria-expanded={menuOpen || !collapsed}
          >
            ☰
          </button>

          {selectedProject ? (
            <div className="topbar-project">
              <button type="button" className="btn ghost back-pill" onClick={leaveProject}>
                <Icon name="back" size={16} />
                <span>My Projects</span>
              </button>
              <span className="topbar-divider" aria-hidden="true" />
              <span className="project-mark" aria-hidden="true">
                <Icon name="chart" size={20} />
              </span>
              <div className="topbar-project-text">
                <div className="topbar-project-title">
                  <h1 title={selectedProject.title}>{selectedProject.title}</h1>
                  <StatusBadge status={selectedProject.status} />
                </div>
                <small>
                  Deadline: {selectedProject.deadline ? formatDate(selectedProject.deadline) : "Not set"}
                  <span className="dot-sep" aria-hidden="true">•</span>
                  Progress: {progress}%
                </small>
              </div>
            </div>
          ) : (
            <div className="topbar-tagline">
              <h3>Keep Track of Feedback. Know What to Do Next.</h3>
            </div>
          )}

          <div className="topbar-right">
            {selectedProject && (
              <Link
                className="icon-link"
                to="/dashboard/project-settings"
                aria-label="Project settings"
                title="Project settings"
              >
                <Icon name="settings" size={20} />
              </Link>
            )}
            <Link className="icon-link bell" to="/dashboard/notifications/new-feedback" aria-label="Notifications">
              <Icon name="bell" size={20} />
              {unread > 0 && <em>{unread}</em>}
            </Link>

            <span className="topbar-divider tall" aria-hidden="true" />

            <div className="user-menu" ref={userMenuRef}>
              <button
                type="button"
                className="user"
                onClick={() => setUserMenu((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={userMenu}
                aria-label="Account menu"
              >
                <span className="avatar">{initials(user?.fullName)}</span>
                <span className="user-info">
                  <span className="user-name">{user?.fullName}</span>
                  {user?.course && <small>{user.course}</small>}
                </span>
                <Icon name="chevron" size={16} className="user-caret" />
              </button>

              {userMenu && (
                <div className="menu user-dropdown" role="menu">
                  <Link role="menuitem" to="/dashboard/account/profile">
                    <Icon name="user" size={16} /> Account
                  </Link>
                  <Link role="menuitem" to="/dashboard/settings/general">
                    <Icon name="settings" size={16} /> Settings
                  </Link>
                  <Link role="menuitem" to="/dashboard/help">
                    <Icon name="help" size={16} /> Help &amp; Guide
                  </Link>
                  <button
                    role="menuitem"
                    type="button"
                    className="danger"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    <Icon name="logout" size={16} />
                    {loggingOut ? "Signing out..." : "Log out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content">
          {logoutError && (
            <div className="alert error" role="alert">
              {logoutError}
            </div>
          )}
          {error && (
            <div
              className="alert error"
              role="alert"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}
            >
              <span>{error}</span>
              <span className="btn-row" style={{ margin: 0 }}>
                {remote && (
                  <button className="btn ghost small" onClick={() => actions.reload()}>
                    Retry
                  </button>
                )}
                <button className="btn ghost small" onClick={clearError}>
                  Dismiss
                </button>
              </span>
            </div>
          )}
          {subTabs && (
            <nav className="subtabs" aria-label={`${section.label} pages`}>
              {subTabs.map((v) => (
                <Link
                  key={v.id}
                  to={`/dashboard/${section.id}/${v.id}`}
                  className={`subtab ${v.id === viewId ? "active" : ""}`}
                >
                  {v.label}
                </Link>
              ))}
            </nav>
          )}
          <Outlet />
        </main>

        <footer className="dash-footer">
          <span>AURA · Academic Updates, Revisions &amp; Actions</span>
          <span>© {new Date().getFullYear()}</span>
        </footer>
      </div>
    </div>
  );
}

export default function Dashboard() {
  return (
    <ProjectProvider>
      <Shell />
    </ProjectProvider>
  );
}