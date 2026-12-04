import SectionContextBar, { useSectionContext } from "../../components/common/SectionContextBar";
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

function AccessDenied({
  title = "Access restricted",
  message,
}) {
  return (
    <Card title={title}>
      <Empty text={message} />

      <div
        className="btn-row"
        style={{
          justifyContent: "center",
        }}
      >
        <Link
          className="btn"
          to="/dashboard/overview"
        >
          Back to Overview
        </Link>
      </div>
    </Card>
  );
}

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

export default function SectionPage() {
  const {
    section: sid,
    view: vid,
  } = useParams();

  const { pathname, search } = useLocation();

  const {
    selectedProject,
    permissions,
  } = useProject();

  const sectionContext = useSectionContext();

  const contextualView =
    (sid === "feedback" && vid !== "details") ||
    (sid === "team" && vid === "tasks") ||
    sid === "files" ||
    (sid === "history" && vid === "timeline");

  const section = findSection(sid);
  const Page = PAGES[sid];

  if (!section || !Page) {
    return (
      <Navigate
        to="/dashboard/overview"
        replace
      />
    );
  }

  if (
    section.scope === "project" &&
    !selectedProject
  ) {
    return (
      <Card title="Open a project first">
        <Empty
          text={
            "This page belongs to a project. " +
            "Open a project to access its sections, " +
            "feedback, submissions, resources, " +
            "history and team."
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
          >
            Go to Projects
          </Link>
        </div>
      </Card>
    );
  }

  if (
    sid === "project-settings" &&
    !permissions?.canManageProject
  ) {
    return (
      <AccessDenied
        title="Project settings restricted"
        message={
          "Only the project leader can manage " +
          "project settings. You can continue " +
          "working through your available " +
          "workspace modules."
        }
      />
    );
  }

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

  return (
    <Suspense fallback={<PageLoading />}>
            <div key={`${pathname}-${selectedProject?.id || ""}-${contextualView ? search : ""}`}>
        {contextualView && <SectionContextBar />}

        {!(contextualView && sectionContext.invalid) && (
        <Page
          view={
            hasViews
              ? vid
              : undefined
          }
        />
        )}
      </div>
    </Suspense>
  );
}