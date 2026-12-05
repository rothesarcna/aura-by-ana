
import { useEffect, useRef, useState } from "react";

import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  getSidebar,
  findSection,
  getPageMeta,
  isInstructorRole,
} from "../../config/navigation";

import {
  ProjectProvider,
  useProject,
} from "../../context/ProjectContext";

import { useAuth } from "../../context/AuthContext";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

import {
  StatusBadge,
  formatDate,
} from "../../components/ui";

import Icon from "../../components/Icons";
import auraLogo from "../../assets/aura_v2.png";

import "./Dashboard.css";

/* ==========================================
   USER INITIALS
========================================== */

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("") || "?";

/* ==========================================
   DASHBOARD SHELL
========================================== */

function Shell() {
  const {
    user,
    data,
    settings,
    selectedProject,
    setSelectedProject,
    projectProgress,
    error,
    clearError,
    remote,
    actions,
  } = useProject();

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

  /* ==========================================
     ROLE AND PROJECT PERMISSIONS
  ========================================== */

  const isInstructor = isInstructorRole(user?.role);

  const projectListLabel = isInstructor
    ? "Supervised Projects"
    : "My Projects";

  const permissions = getProjectPermissions(
    user,
    selectedProject,
    data?.members || []
  );

  const navigationOptions = {
    hasProject: Boolean(selectedProject),
    role: user?.role,
    canManageProject: permissions.canManageProject,
  };

  const sidebar = getSidebar(navigationOptions);

  const pageMeta = getPageMeta(
    sectionId,
    viewId,
    Boolean(selectedProject),
    navigationOptions
  );

  const subTabs =
    pageMeta?.tabs?.length
      ? pageMeta.tabs
      : null;

  const progress = selectedProject
    ? projectProgress(selectedProject)
    : 0;

  /* ==========================================
     MENU LIFECYCLE
  ========================================== */

  useEffect(() => {
    setMenuOpen(false);
    setUserMenu(false);
  }, [pathname]);

  useEffect(() => {
    if (!userMenu) {
      return undefined;
    }

    const onClick = (event) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target)
      ) {
        setUserMenu(false);
      }
    };

    const onKey = (event) => {
      if (event.key === "Escape") {
        setUserMenu(false);
      }
    };

    document.addEventListener(
      "mousedown",
      onClick
    );

    document.addEventListener(
      "keydown",
      onKey
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        onClick
      );

      document.removeEventListener(
        "keydown",
        onKey
      );
    };
  }, [userMenu]);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const onKey = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener(
      "keydown",
      onKey
    );

    return () => {
      document.removeEventListener(
        "keydown",
        onKey
      );
    };
  }, [menuOpen]);

  /* ==========================================
     NOTIFICATION BADGES
  ========================================== */

  const unread = data?.notifications
    ? data.notifications.filter(
        (notification) =>
          !notification.read &&
          settings?.notify?.[notification.category] !== false
      ).length
    : 0;

  const unresolvedFeedback = (
    data?.feedback || []
  ).filter(
    (feedback) =>
      !feedback.archived &&
      feedback.status !== "Resolved" &&
      feedback.status !== "Closed"
  ).length;

  const badges = {
    unresolvedFeedback,
  };

  /* ==========================================
     ACCOUNT ACTIONS
  ========================================== */

  const handleLogout = async () => {
    if (loggingOut) {
      return;
    }

    setLoggingOut(true);
    setLogoutError("");

    try {
      await logout();

      navigate("/login", {
        replace: true,
      });
    } catch (err) {
      setLogoutError(
        err.message ||
        "Unable to sign out. Please try again."
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const leaveProject = () => {
    setSelectedProject(null);
    navigate("/dashboard/overview");
  };

  /* ==========================================
     DASHBOARD LAYOUT
  ========================================== */

  return (
    <div
      className={`dash ${
        settings?.compact ? "compact" : ""
      } ${
        collapsed ? "collapsed" : ""
      }`}
      data-theme={settings?.theme}
    >
      {/* SIDEBAR */}

      <aside
        className={`sidebar ${
          menuOpen ? "open" : ""
        }`}
        aria-label="Navigation"
        id="workspace-navigation"
      >
        <Link
          to="/dashboard/overview"
          className="sidebar-brand"
          aria-label="AURA home"
          onClick={() => setSelectedProject(null)}
        >
          <img
            src={auraLogo}
            alt="AURA Logo"
            className="brand-logo"
          />
        </Link>

        <nav>
          {sidebar.map((group) => (
            <div
              key={group.heading}
              className="nav-block"
            >
              <div className="nav-group">
                {group.heading}
              </div>

              {group.items.map((item) => {
                const active = item.match(
                  sectionId,
                  viewId
                );

                const count = item.badge
                  ? badges[item.badge]
                  : 0;

                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    className={`nav-head ${
                      active ? "active" : ""
                    }`}
                    aria-current={
                      active ? "page" : undefined
                    }
                    title={item.label}
                  >
                    <Icon
                      name={item.icon}
                      size={20}
                    />

                    <span className="nav-label">
                      {item.label}
                    </span>

                    {count > 0 && (
                      <span className="nav-badge">
                        {count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-user">
          <span className="avatar">
            {initials(user?.fullName)}
          </span>

          <span className="sidebar-user-info">
            <span className="sidebar-user-name">
              {user?.fullName}
            </span>

            <small>
              {isInstructor
                ? "Instructor"
                : user?.email || user?.course}
            </small>
          </span>
        </div>
      </aside>

      {/* MOBILE OVERLAY */}

      {menuOpen && (
        <div
          className="scrim"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="dash-main">
        {/* TOPBAR */}

        <header className="topbar">
          <button
            type="button"
            className="hamburger"
            onClick={() =>
              window.innerWidth <= 900
                ? setMenuOpen(true)
                : setCollapsed((current) => !current)
            }
            aria-label="Open menu"
            aria-controls="workspace-navigation"
            aria-expanded={menuOpen || !collapsed}
          >
            ☰
          </button>

          {selectedProject ? (
            <div className="topbar-project">
              <button
                type="button"
                className="btn ghost back-pill"
                onClick={leaveProject}
              >
                <Icon
                  name="back"
                  size={16}
                />

                <span>
                  {projectListLabel}
                </span>
              </button>

              <span
                className="topbar-divider"
                aria-hidden="true"
              />

              <span
                className="project-mark"
                aria-hidden="true"
              >
                <Icon
                  name="chart"
                  size={20}
                />
              </span>

              <div className="topbar-project-text">
                <div className="topbar-project-title">
                  <h1 title={selectedProject.title}>
                    {selectedProject.title}
                  </h1>

                  <StatusBadge
                    status={selectedProject.status}
                  />
                </div>

                <small>
                  Deadline:{" "}
                  {selectedProject.deadline
                    ? formatDate(selectedProject.deadline)
                    : "Not set"}

                  <span
                    className="dot-sep"
                    aria-hidden="true"
                  >
                    •
                  </span>

                  Progress: {progress}%
                </small>
              </div>
            </div>
          ) : (
            <div className="topbar-tagline">
              <h3>
                {isInstructor
                  ? "Review Student Work. Guide Academic Progress."
                  : "Keep Track of Feedback. Know What to Do Next."}
              </h3>
            </div>
          )}

          <div className="topbar-right">
            <button
              type="button"
              className="theme-toggle"
              title={settings.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={settings.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() =>
                actions.updateSettings({
                  theme: settings.theme === "dark" ? "light" : "dark",
                })
              }
            >
              {settings.theme === "dark" ? (
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
                </svg>
              ) : (
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z" />
                </svg>
              )}
            </button>
            {/* PROJECT SETTINGS — LEADER ONLY */}

            {selectedProject &&
              permissions.canManageProject && (
                <Link
                  className="icon-link"
                  to="/dashboard/project-settings"
                  aria-label="Project settings"
                  title="Project settings"
                >
                  <Icon
                    name="settings"
                    size={20}
                  />
                </Link>
              )}

            {/* NOTIFICATIONS */}

            <Link
              className="icon-link bell"
              to="/dashboard/notifications/new-feedback"
              aria-label="Notifications"
            >
              <Icon
                name="bell"
                size={20}
              />

              {unread > 0 && (
                <em>{unread}</em>
              )}
            </Link>

            <span
              className="topbar-divider tall"
              aria-hidden="true"
            />

            {/* ACCOUNT MENU */}

            <div
              className="user-menu"
              ref={userMenuRef}
            >
              <button
                type="button"
                className="user"
                onClick={() =>
                  setUserMenu((current) => !current)
                }
                aria-haspopup="menu"
                aria-expanded={userMenu}
                aria-label="Account menu"
              >
                <span className="avatar">
                  {initials(user?.fullName)}
                </span>

                <span className="user-info">
                  <span className="user-name">
                    {user?.fullName}
                  </span>

                  {isInstructor ? (
                    <small>Instructor</small>
                  ) : (
                    user?.course && (
                      <small>{user.course}</small>
                    )
                  )}
                </span>

                <Icon
                  name="chevron"
                  size={16}
                  className="user-caret"
                />
              </button>

              {userMenu && (
                <div
                  className="menu user-dropdown"
                  role="menu"
                >
                  <Link
                    role="menuitem"
                    to="/dashboard/account/profile"
                  >
                    <Icon
                      name="user"
                      size={16}
                    />

                    Account
                  </Link>

                  <Link
                    role="menuitem"
                    to="/dashboard/settings/general"
                  >
                    <Icon
                      name="settings"
                      size={16}
                    />

                    Settings
                  </Link>

                  <Link
                    role="menuitem"
                    to="/dashboard/help"
                  >
                    <Icon
                      name="help"
                      size={16}
                    />

                    Help &amp; Guide
                  </Link>

                  <button
                    role="menuitem"
                    type="button"
                    className="danger"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    <Icon
                      name="logout"
                      size={16}
                    />

                    {loggingOut
                      ? "Signing out..."
                      : "Log out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* MAIN CONTENT */}

        <main className="content">
          {logoutError && (
            <div
              className="alert error"
              role="alert"
            >
              {logoutError}
            </div>
          )}

          {error && (
            <div
              className="alert error"
              role="alert"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                marginBottom: 16,
              }}
            >
              <span>{error}</span>

              <span
                className="btn-row"
                style={{ margin: 0 }}
              >
                {remote && (
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => actions.reload()}
                  >
                    Retry
                  </button>
                )}

                <button
                  type="button"
                  className="btn ghost small"
                  onClick={clearError}
                >
                  Dismiss
                </button>
              </span>
            </div>
          )}

          {/* CONTEXTUAL PAGE TABS */}

          {subTabs && section && (
            <nav
              className="subtabs"
              aria-label={`${
                pageMeta?.title || section.label
              } pages`}
            >
              {subTabs.map((view) => (
                <Link
                  key={view.id}
                  to={`/dashboard/${section.id}/${view.id}`}
                  className={`subtab ${
                    view.id === viewId
                      ? "active"
                      : ""
                  }`}
                  aria-current={
                    view.id === viewId
                      ? "page"
                      : undefined
                  }
                >
                  {view.label}
                </Link>
              ))}
            </nav>
          )}

          <Outlet />
        </main>

        {/* FOOTER */}

        <footer className="dash-footer">
          <span>
            AURA · Academic Updates, Revisions &amp; Actions
          </span>

          <span>
            © {new Date().getFullYear()}
          </span>
        </footer>
      </div>
    </div>
  );
}

/* ==========================================
   DASHBOARD PROVIDER
========================================== */

export default function Dashboard() {
  return (
    <ProjectProvider>
      <Shell />
    </ProjectProvider>
  );
}
