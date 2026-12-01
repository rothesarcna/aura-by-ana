import { lazy, Suspense } from "react";

import {
  Link,
  Navigate,
  useLocation,
  useParams,
} from "react-router-dom";

import { findSection } from "../../config/navigation";
import { useProject } from "../../context/ProjectContext";
import { Card, Empty } from "../../components/ui";

/* ==========================================
   LAZY-LOADED WORKSPACE MODULES
========================================== */

const Overview = lazy(
  () => import("../dashboard/Overview")
);

const Components = lazy(
  () => import("../../components/common/Components")
);

const Feedback = lazy(
  () => import("../feedback/Feedback")
);

const Revisions = lazy(
  () => import("../revisions/Revisions")
);

const Files = lazy(
  () => import("../submissions/Files")
);

const History = lazy(
  () => import("../revisions/History")
);

const Team = lazy(
  () => import("../team/Team")
);

const Account = lazy(
  () => import("../account/Account")
);

const Notifications = lazy(
  () => import("../dashboard/Notifications")
);

const Settings = lazy(
  () => import("../account/Settings")
);

const Help = lazy(
  () => import("../help/Help")
);

const ProjectSettings = lazy(
  () => import("./ProjectSettings")
);

/* ==========================================
   WORKSPACE PAGE REGISTRY
========================================== */

const PAGES = {
  overview: Overview,
  components: Components,
  feedback: Feedback,
  revisions: Revisions,
  files: Files,
  history: History,
  team: Team,
  account: Account,
  notifications: Notifications,
  settings: Settings,
  help: Help,
  "project-settings": ProjectSettings,
};

/* ==========================================
   PAGE LOADING STATE
========================================== */

function PageLoading() {
  return (
    <Card>
      <div
        className="empty"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        Loading workspace...
      </div>
    </Card>
  );
}

/* ==========================================
   DASHBOARD ENTRY POINT
========================================== */

export function DashboardHome() {
  const { settings } = useProject();

  return (
    <Navigate
      to={
        settings?.landing ||
        "/dashboard/overview"
      }
      replace
    />
  );
}

/* ==========================================
   WORKSPACE ROUTE
========================================== */

export default function SectionPage() {
  const {
    section: sid,
    view: vid,
  } = useParams();

  const { pathname } = useLocation();

  const {
    selectedProject,
  } = useProject();

  const section = findSection(sid);

  const Page = PAGES[sid];

  /* Invalid route */

  if (!section || !Page) {
    return (
      <Navigate
        to="/dashboard/overview"
        replace
      />
    );
  }

  /* Project access requirement */

  if (
    section.scope === "project" &&
    !selectedProject
  ) {
    return (
      <Card title="Open a project first">
        <Empty
          text={
            "This page belongs to a project. " +
            "Open one from My Projects to see " +
            "its sections, feedback, revisions, " +
            "files, history and team."
          }
        />

        <div
          className="btn-row"
          style={{
            justifyContent: "center",
          }}
        >
          <Link
            className="btn"
            to="/dashboard/overview"
            style={{ color: "#fff" }}
          >
            Go to My Projects
          </Link>
        </div>
      </Card>
    );
  }

  /* Validate the selected view */

  const hasViews =
    Array.isArray(section.views) &&
    section.views.length > 0;

  if (
    hasViews &&
    !section.views.some(
      (view) => view.id === vid
    )
  ) {
    return (
      <Navigate
        to={
          `/dashboard/${sid}/` +
          section.views[0].id
        }
        replace
      />
    );
  }

  /* Render the selected workspace module */

  return (
    <Suspense fallback={<PageLoading />}>
      <div key={pathname}>
        <Page
          view={
            hasViews
              ? vid
              : undefined
          }
        />
      </div>
    </Suspense>
  );
}