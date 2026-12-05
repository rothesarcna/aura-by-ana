import {
  Link,
  useLocation,
  useSearchParams,
} from "react-router-dom";

import { useProject } from "../../context/ProjectContext";

import {
  resolveSection,
  sectionDetailsRoute,
} from "../../utils/sectionNavigation";

import "./SectionContextBar.css";

export function useSectionContext() {
  const { data } = useProject();

  const [params] = useSearchParams();

  const requestedId = params.get("componentId");

  const section = resolveSection(
    data.components || [],
    requestedId
  );

  return {
    section,
    componentId: section
      ? String(section.id)
      : "",
    requestedId,
    invalid: Boolean(requestedId && !section),
  };
}

export default function SectionContextBar() {
  const { pathname } = useLocation();

  const [params] = useSearchParams();

  const { section, invalid } =
    useSectionContext();

  if (!section && !invalid) {
    return null;
  }

  const clearedParams =
    new URLSearchParams(params);

  clearedParams.delete("componentId");

  const search = clearedParams.toString();

  const clearRoute = search
    ? `${pathname}?${search}`
    : pathname;

  if (invalid) {
    return (
      <div
        className="section-context-bar"
        role="alert"
      >
        <div className="section-context-info">
          <strong>Section unavailable</strong>

          <small>
            This section is archived or does not
            belong to the current project.
          </small>
        </div>

        <div className="section-context-actions">
          <Link
            className="btn ghost small"
            to="/dashboard/components/list"
          >
            Project Sections
          </Link>

          <Link
            className="btn ghost small"
            to={clearRoute}
          >
            Clear section filter
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="section-context-bar">
      <div className="section-context-info">
        <small>SECTION WORKSPACE</small>

        <strong>{section.name}</strong>

        <small>
          Showing records associated with this section.
        </small>
      </div>

      <div className="section-context-actions">
        <Link
          className="btn ghost small"
          to={sectionDetailsRoute(section.id)}
        >
          ← Back to section
        </Link>

        <Link
          className="btn ghost small"
          to={clearRoute}
        >
          Clear section filter
        </Link>
      </div>
    </div>
  );
}