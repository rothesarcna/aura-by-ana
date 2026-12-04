import { filterSectionRecords } from "../../utils/sectionNavigation";
import { useSectionContext } from "../../components/common/SectionContextBar";

import { useState } from "react";
import { Link } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import {
  Card,
  Empty,
  StatusBadge,
  formatDate,
} from "../../components/ui";
import { projectApi } from "../../services/projectApi";

// ==========================================
// HELPERS
// ==========================================

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

const EMPTY_FILTER = {
  q: "",
  componentId: "",
  type: "",
  from: "",
  to: "",
};

const newestFirst = (a, b) =>
  String(b.date || "").localeCompare(
    String(a.date || "")
  ) ||
  (Number(b.id) || 0) -
    (Number(a.id) || 0);

// ==========================================
// RELATED RECORD LINKS
// ==========================================

function HistoryLinks({ entry, components }) {
  const component = components.find((item) =>
    sameId(item.id, entry.componentId)
  );

  return (
    <div className="toolbar">
      {component && (
        <Link
          className="btn ghost small"
          to={`/dashboard/components/details?id=${component.id}`}
        >
          View section
        </Link>
      )}

      {entry.feedbackId && (
        <Link
          className="btn ghost small"
          to={`/dashboard/feedback/details?id=${entry.feedbackId}`}
        >
          View related feedback
        </Link>
      )}

      {entry.taskId && (
        <Link
          className="btn ghost small"
          to="/dashboard/team/tasks"
        >
          View next actions
        </Link>
      )}
    </div>
  );
}

// ==========================================
// HISTORY RECORD
// ==========================================

function HistoryItem({
  entry,
  components,
  compName,
}) {
  return (
    <div className="feedback-row">
      <div className="fb-top">
        <span className={`type type-${entry.type}`}>
          {entry.eventType || entry.type}
        </span>

        {entry.componentId && (
          <span className="chip">
            {entry.componentName ||
              compName(entry.componentId)}
          </span>
        )}
      </div>

      <p>{entry.message}</p>

      {entry.oldValue != null &&
        entry.newValue != null && (
          <p className="muted">
            {entry.oldValue} → {entry.newValue}
          </p>
        )}

      <small className="muted">
        {entry.author || "System"} ·{" "}
        {formatDate(entry.date)}
      </small>

      <HistoryLinks
        entry={entry}
        components={components}
      />
    </div>
  );
}

// ==========================================
// HISTORY FILTERS
// ==========================================

function HistoryFilters({
  filter,
  setFilter,
  components,
  types,
  showType,
}) {
  const update = (key) => (event) => {
    setFilter((previous) => ({
      ...previous,
      [key]: event.target.value,
    }));
  };

  return (
    <div className="toolbar">
      <label>
        Search
        <input
          value={filter.q}
          onChange={update("q")}
          placeholder="Search history..."
        />
      </label>

      <label>
        Filter by component
        <select
          value={filter.componentId}
          onChange={update("componentId")}
        >
          <option value="">All components</option>

          {components.map((component) => (
            <option
              key={component.id}
              value={component.id}
            >
              {component.name}
            </option>
          ))}
        </select>
      </label>

      {showType && (
        <label>
          Event type
          <select
            value={filter.type}
            onChange={update("type")}
          >
            <option value="">All events</option>

            {types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
      )}

      <label>
        From
        <input
          type="date"
          value={filter.from}
          onChange={update("from")}
        />
      </label>

      <label>
        To
        <input
          type="date"
          value={filter.to}
          onChange={update("to")}
        />
      </label>

      <button
        type="button"
        className="btn ghost"
        onClick={() =>
          setFilter({ ...EMPTY_FILTER })
        }
      >
        Clear filters
      </button>
    </div>
  );
}

// ==========================================
// FEEDBACK ARCHIVE RECORD
// ==========================================

function ArchivedFeedback({
  feedback,
  compName,
}) {
  return (
    <div className="feedback-row">
      <div className="fb-top">
        <StatusBadge status={feedback.status} />

        <span className="chip">
          Version {feedback.version || 1}
        </span>

        <span className="chip">
          {feedback.type === "clarification"
            ? "Clarification"
            : "Feedback"}
        </span>

        <span className="chip">
          {feedback.componentName ||
            compName(feedback.componentId)}
        </span>
      </div>

      <p>{feedback.text}</p>

      <small className="muted">
        {feedback.author} ·{" "}
        {formatDate(feedback.date)}
      </small>

      <div className="toolbar">
        <Link
          className="btn ghost small"
          to={`/dashboard/feedback/details?id=${feedback.id}`}
        >
          View feedback record
        </Link>

        {feedback.supersededById && (
          <Link
            className="btn ghost small"
            to={`/dashboard/feedback/details?id=${feedback.supersededById}`}
          >
            View replacement version
          </Link>
        )}
      </div>
    </div>
  );
}

// ==========================================
// MAIN HISTORY CONTENT
// ==========================================

function HistoryContent({ view }) {
  const { data, compName, remote } =
    useProject();

    const { componentId } = useSectionContext();

  const history = filterSectionRecords(
    data.history || [],
    componentId
  );

  const feedbackHistory =
    data.feedbackHistory || [];

  const components = data.components || [];

  const [filter, setFilter] = useState({
    ...EMPTY_FILTER,
  });

  const [report, setReport] = useState(null);

  const [reportError, setReportError] =
    useState("");

  const [generating, setGenerating] =
    useState(false);

  // ========================================
  // REPORT GENERATION
  // ========================================

  const makeReport = async () => {
    if (!data.project?.id || generating) {
      return;
    }

    setReportError("");
    setGenerating(true);

    try {
      const result =
        await projectApi.generateReport(
          data.project.id
        );

      setReport(result);
    } catch (error) {
      setReportError(
        error?.message ||
          "Could not generate the report."
      );
    } finally {
      setGenerating(false);
    }
  };

  // ========================================
  // SEARCH AND FILTERING
  // ========================================

  const query = filter.q
    .trim()
    .toLowerCase();

  const invalidRange = Boolean(
    filter.from &&
      filter.to &&
      filter.from > filter.to
  );

  const matches = (entry) => {
    if (invalidRange) return false;

    const date = String(
      entry.date || ""
    ).slice(0, 10);

    const searchable = [
      entry.message,
      entry.text,
      entry.author,
      entry.eventType,
      entry.type,
      entry.status,
      entry.componentName,
      compName(entry.componentId),
      entry.oldValue,
      entry.newValue,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      (!filter.componentId ||
        sameId(
          entry.componentId,
          filter.componentId
        )) &&
      (!filter.from ||
        date >= filter.from) &&
      (!filter.to ||
        date <= filter.to) &&
      (!query ||
        searchable.includes(query))
    );
  };

  const types = [
    ...new Set(
      history
        .map(
          (entry) =>
            entry.eventType || entry.type
        )
        .filter(Boolean)
    ),
  ].sort();

  const filteredHistory = history
    .filter(matches)
    .filter(
      (entry) =>
        !filter.type ||
        (entry.eventType || entry.type) ===
          filter.type
    )
    .sort(newestFirst);

  const revisions = filteredHistory.filter(
    (entry) =>
      entry.type === "revision" ||
      entry.eventType === "Revision"
  );

  const previousFeedback = feedbackHistory
    .filter(matches)
    .sort(newestFirst);

  // ========================================
  // TIMELINE GROUPING
  // ========================================

  const groups = filteredHistory.reduce(
    (result, entry) => {
      const day = formatDate(entry.date);

      (result[day] ||= []).push(entry);

      return result;
    },
    {}
  );

  const count =
    view === "previous-feedback"
      ? previousFeedback.length
      : view === "changes"
        ? revisions.length
        : filteredHistory.length;

  // ========================================
  // RENDER
  // ========================================

  return (
    <>
      <HistoryFilters
        filter={filter}
        setFilter={setFilter}
        components={components}
        types={types}
        showType={
          view !== "previous-feedback" &&
          view !== "changes"
        }
      />

      {invalidRange && (
        <p role="alert">
          The start date must not be after
          the end date.
        </p>
      )}

      <p className="muted">
        {count} record
        {count === 1 ? "" : "s"} found.
      </p>

      {/* ==================================
          REVISION TIMELINE
          ================================== */}

      {view === "timeline" && (
        <>
          {filteredHistory.length === 0 && (
            <Card>
              <Empty />
            </Card>
          )}

          {Object.entries(groups).map(
            ([day, entries]) => (
              <div
                key={day}
                className="timeline-day"
              >
                <h4>Activity on {day}</h4>

                <Card>
                  {entries.map((entry) => (
                    <HistoryItem
                      key={entry.id}
                      entry={entry}
                      components={components}
                      compName={compName}
                    />
                  ))}
                </Card>
              </div>
            )
          )}
        </>
      )}

      {/* ==================================
          PREVIOUS FEEDBACK
          ================================== */}

      {view === "previous-feedback" && (
        <Card title="Feedback archive">
          {previousFeedback.length === 0 && (
            <Empty />
          )}

          {previousFeedback.map(
            (feedback) => (
              <ArchivedFeedback
                key={feedback.id}
                feedback={feedback}
                compName={compName}
              />
            )
          )}
        </Card>
      )}

      {/* ==================================
          CHANGES MADE
          ================================== */}

      {view === "changes" && (
        <Card title="Documented academic revisions">
          {revisions.length === 0 && (
            <Empty />
          )}

          {revisions.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              components={components}
              compName={compName}
            />
          ))}
        </Card>
      )}

      {/* ==================================
          REVISION RECORDS
          ================================== */}

      {![
        "timeline",
        "previous-feedback",
        "changes",
      ].includes(view) && (
        <>
          {remote && (
            <div className="toolbar">
              <button
                type="button"
                className="btn"
                disabled={generating}
                onClick={makeReport}
              >
                {generating
                  ? "Generating..."
                  : "Generate report"}
              </button>

              {report && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() =>
                    window.print()
                  }
                >
                  Print / save as PDF
                </button>
              )}

              {reportError && (
                <span role="alert">
                  {reportError}
                </span>
              )}
            </div>
          )}

          {report && (
            <Card title="Revision history report">
              <pre
                style={{
                  whiteSpace: "pre-wrap",
                  margin: 0,
                }}
              >
                {report.data}
              </pre>
            </Card>
          )}

          <Card title="Project activity records">
            {filteredHistory.length === 0 && (
              <Empty />
            )}

            {filteredHistory.map((entry) => (
              <HistoryItem
                key={entry.id}
                entry={entry}
                components={components}
                compName={compName}
              />
            ))}
          </Card>
        </>
      )}
    </>
  );
}

// ==========================================
// PROJECT-SCOPED HISTORY
// ==========================================

export default function History({ view }) {
  const { data } = useProject();

  return (
    <HistoryContent
      key={`${data.project?.id || "none"}:${view}`}
      view={view}
    />
  );
}
