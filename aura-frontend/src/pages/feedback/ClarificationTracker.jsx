import { filterSectionRecords, sectionRoute } from "../../utils/sectionNavigation";
import { useSectionContext } from "../../components/common/SectionContextBar";

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import {
  Card,
  Empty,
  StatusBadge,
  formatDate,
} from "../../components/ui";
import {
  getProjectPermissions,
} from "../../utils/projectPermissions";
import {
  getFeedbackVersions,
} from "../../utils/feedbackLifecycle";

// ==========================================
// HELPERS
// ==========================================

const sameId = (a, b) =>
  a != null &&
  b != null &&
  a !== "" &&
  b !== "" &&
  String(a) === String(b);

function getClarificationState(item) {
  if (item.status === "Resolved") {
    return "Resolved";
  }

  if (item.status === "Superseded") {
    return "Superseded";
  }

  return item.replies?.length > 0
    ? "Has replies"
    : "Awaiting reply";
}

function getOriginalFeedback(item, history) {
  return history.find((feedback) =>
    sameId(
      feedback.id,
      item.clarifiesFeedbackId
    )
  );
}

// ==========================================
// CLARIFICATION FORM
// ==========================================

function ClarificationForm({ onCancel }) {
  const {
    data,
    actions,
    user,
    permissions: contextPermissions,
  } = useProject();

  const navigate = useNavigate();

  const permissions =
    contextPermissions ||
    getProjectPermissions(
      user,
      data.project,
      data.members || []
    );

  const { componentId, invalid } = useSectionContext();

  const components = (
    data.components || []
  ).filter(
    (item) =>
      !item.archived &&
      (!componentId || sameId(item.id, componentId))
  );

  const history =
    data.feedbackHistory || [];

  const [form, setForm] = useState({
    componentId,
    feedbackId: "",
    text: "",
  });

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const availableFeedback = history.filter(
    (item) =>
      item.type === "feedback" &&
      sameId(
        item.componentId,
        form.componentId
      )
  );

  const original = availableFeedback.find(
    (item) =>
      sameId(item.id, form.feedbackId)
  );

  const submit = async (event) => {
    event.preventDefault();

    if (saving) return;

    if (invalid) {
      setError(
        "The selected project section is unavailable."
      );
      return;
    }

    if (
      componentId &&
      !sameId(form.componentId, componentId)
    ) {
      setError(
        "This clarification must belong to the selected section."
      );
      return;
    }

    if (!permissions.canModifyWork) {
      setError(
        "You do not have permission to record clarification requests."
      );
      return;
    }

    const component = components.find(
      (item) =>
        sameId(item.id, form.componentId)
    );

    if (!component) {
      setError(
        "Select a valid project section."
      );
      return;
    }

    if (form.feedbackId && !original) {
      setError(
        "Select feedback belonging to this section."
      );
      return;
    }

    if (!form.text.trim()) {
      setError(
        "Write your clarification question."
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const result =
        await actions.addFeedback({
          componentId: component.id,
          type: "clarification",
          givenBy: user?.fullName || "",
          text: form.text.trim(),
          clarifiesFeedbackId:
            original?.id || null,
        });

      if (!result) {
        setError(
          "Could not record the clarification. Check the server message."
        );
        return;
      }

      if (result.id) {
        navigate(
          sectionRoute(
            `/dashboard/feedback/details?id=${result.id}`,
            componentId
          )
        );
      } else {
        onCancel();
      }
    } catch (err) {
      setError(
        err?.message ||
          "Could not record the clarification."
      );
    } finally {
      setSaving(false);
    }
  };

  if (!permissions.canModifyWork) {
    return null;
  }

  if (components.length === 0) {
    return (
      <Card title="New clarification">
        <Empty text="Create a project section before asking a question." />

        <Link
          className="btn"
          to="/dashboard/components/list"
        >
          Go to project sections
        </Link>
      </Card>
    );
  }

  return (
    <Card title="New clarification request">
      <form
        className="form"
        onSubmit={submit}
      >
        {error && (
          <p role="alert">{error}</p>
        )}

        <label>
          Project section *

          <select
            value={form.componentId}
            required
            disabled={saving || Boolean(componentId) || invalid}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                componentId:
                  event.target.value,
                feedbackId: "",
              }))
            }
          >
            <option value="">
              Select a project section
            </option>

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

        <label>
          Related feedback

          <select
            value={form.feedbackId}
            disabled={
              saving ||
              !form.componentId
            }
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                feedbackId:
                  event.target.value,
              }))
            }
          >
            <option value="">
              General section question
            </option>

            {availableFeedback.map(
              (feedback) => (
                <option
                  key={feedback.id}
                  value={feedback.id}
                >
                  {feedback.text.slice(0, 100)}
                  {" — v"}
                  {feedback.version || 1}
                  {" · "}
                  {feedback.status}
                </option>
              )
            )}
          </select>
        </label>

        {original && (
          <div className="reply">
            <strong>
              Original feedback
            </strong>

            <p>{original.text}</p>

            <small className="muted">
              {original.author}
              {" · Version "}
              {original.version || 1}
            </small>
          </div>
        )}

        <label>
          Asked by

          <input
            value={user?.fullName || ""}
            readOnly
          />
        </label>

        <label>
          Clarification question *

          <textarea
            rows={5}
            required
            maxLength={5000}
            disabled={saving}
            value={form.text}
            placeholder="What part of the instructions needs clarification?"
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                text: event.target.value,
              }))
            }
          />
        </label>

        <p className="muted">
          Your question will remain linked
          to this section and the selected
          feedback record.
        </p>

        <div className="btn-row">
          <button
            type="button"
            className="btn ghost"
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn"
            disabled={
              saving ||
              !form.componentId ||
              !form.text.trim()
            }
          >
            {saving
              ? "Saving..."
              : "Record clarification"}
          </button>
        </div>
      </form>
    </Card>
  );
}

// ==========================================
// CLARIFICATION RECORD
// ==========================================

function ClarificationRecord({
  item,
  history,
  compName,
}) {
  const original = getOriginalFeedback(
    item,
    history
  );

  const versions = original
    ? getFeedbackVersions(
        original,
        history
      )
    : [];

  const latest =
    versions[versions.length - 1];

  const replies = item.replies || [];

  const lastReply =
    replies[replies.length - 1];

  return (
    <div className="feedback-row">
      <div className="fb-top">
        <StatusBadge status={item.status} />

        <span className="chip">
          {getClarificationState(item)}
        </span>

        <span className="chip">
          {item.componentName ||
            compName(item.componentId)}
        </span>
      </div>

      <p className="fb-text">
        {item.text}
      </p>

      <small className="muted">
        Asked by {item.author}
        {" · "}
        {formatDate(item.date)}
        {" · "}
        Version {item.version || 1}
      </small>

      {original && (
        <div className="reply">
          <strong>Related feedback</strong>

          <p>{original.text}</p>

          <small className="muted">
            Version {original.version || 1}
            {" · "}
            {original.status}
          </small>

          <div className="toolbar">
            <Link
              className="btn ghost small"
              to={`/dashboard/feedback/details?id=${original.id}`}
            >
              View original feedback
            </Link>

            {latest &&
              !sameId(
                latest.id,
                original.id
              ) && (
                <Link
                  className="btn ghost small"
                  to={`/dashboard/feedback/details?id=${latest.id}`}
                >
                  View latest instructions
                </Link>
              )}
          </div>
        </div>
      )}

      {!original &&
        item.clarifiesFeedbackId && (
          <p className="muted">
            The related feedback record
            is currently unavailable.
          </p>
        )}

      {!item.clarifiesFeedbackId && (
        <p className="muted">
          General section question
        </p>
      )}

      {lastReply && (
        <div className="reply">
          <strong>Latest reply</strong>

          <p>{lastReply.text}</p>

          <small className="muted">
            {lastReply.author}
            {" · "}
            {formatDate(lastReply.date)}
          </small>
        </div>
      )}

      <div className="toolbar">
        <span className="muted">
          {replies.length}
          {" "}
          {replies.length === 1
            ? "reply"
            : "replies"}
        </span>

        <Link
          className="btn ghost small"
          to={`/dashboard/feedback/details?id=${item.id}`}
        >
          Open discussion
        </Link>

        {item.supersededById && (
          <Link
            className="btn ghost small"
            to={`/dashboard/feedback/details?id=${item.supersededById}`}
          >
            View replacement version
          </Link>
        )}
      </div>
    </div>
  );
}

// ==========================================
// TRACKER CONTENT
// ==========================================

function TrackerContent() {
  const {
    data,
    user,
    compName,
    permissions: contextPermissions,
  } = useProject();

  const permissions =
    contextPermissions ||
    getProjectPermissions(
      user,
      data.project,
      data.members || []
    );

  const history =
    data.feedbackHistory || [];

  const components =
    data.components || [];

  const { componentId } = useSectionContext();

  const active = filterSectionRecords(
    data.feedback || [],
    componentId
  ).filter(
    (item) =>
      item.type === "clarification"
  );

  const historical = filterSectionRecords(history, componentId).filter(
    (item) =>
      item.type === "clarification" &&
      item.status === "Superseded"
  );

  const [creating, setCreating] =
    useState(false);

  const [query, setQuery] =
    useState("");

  const [section, setSection] =
    useState("");

  const [status, setStatus] =
    useState("");

  const [includeHistory, setIncludeHistory] =
    useState(false);

  const awaiting = active.filter(
    (item) =>
      getClarificationState(item) ===
      "Awaiting reply"
  ).length;

  const answered = active.filter(
    (item) =>
      getClarificationState(item) ===
      "Has replies"
  ).length;

  const resolved = active.filter(
    (item) =>
      item.status === "Resolved"
  ).length;

  const source = includeHistory
    ? [...active, ...historical]
    : active;

  const normalizedQuery = query
    .trim()
    .toLowerCase();

  const shown = source
    .filter((item) => {
      const original =
        getOriginalFeedback(
          item,
          history
        );

      const searchable = [
        item.text,
        item.author,
        item.componentName,
        compName(item.componentId),
        original?.text,
        ...(item.replies || []).map(
          (reply) => reply.text
        ),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        (!section ||
          sameId(
            item.componentId,
            section
          )) &&
        (!status ||
          getClarificationState(item) ===
            status) &&
        (!normalizedQuery ||
          searchable.includes(
            normalizedQuery
          ))
      );
    })
    .sort(
      (a, b) =>
        String(b.date || "")
          .localeCompare(
            String(a.date || "")
          ) ||
        (Number(b.id) || 0) -
          (Number(a.id) || 0)
    );

  return (
    <>
      <div className="grid-3">
        <Card title="Awaiting reply">
          <div className="big-number">
            {awaiting}
          </div>
        </Card>

        <Card title="Open with replies">
          <div className="big-number">
            {answered}
          </div>
        </Card>

        <Card title="Resolved">
          <div className="big-number">
            {resolved}
          </div>
        </Card>
      </div>

      <p className="muted">
        Track unclear instructions,
        record responses and keep
        clarification questions connected
        to their original feedback.
      </p>

      {permissions.canModifyWork &&
        !creating && (
          <div className="toolbar">
            <button
              type="button"
              className="btn"
              onClick={() =>
                setCreating(true)
              }
            >
              + New clarification
            </button>
          </div>
        )}

      {creating && (
        <ClarificationForm
          onCancel={() =>
            setCreating(false)
          }
        />
      )}

      <div className="toolbar">
        <label>
          Search

          <input
            value={query}
            placeholder="Search clarifications..."
            onChange={(event) =>
              setQuery(event.target.value)
            }
          />
        </label>

        <label>
          Project section

          <select
            value={section}
            onChange={(event) =>
              setSection(event.target.value)
            }
          >
            <option value="">
              All sections
            </option>

            {components.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Clarification status

          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value)
            }
          >
            <option value="">
              All statuses
            </option>

            <option value="Awaiting reply">
              Awaiting reply
            </option>

            <option value="Has replies">
              Has replies
            </option>

            <option value="Resolved">
              Resolved
            </option>

            {includeHistory && (
              <option value="Superseded">
                Superseded
              </option>
            )}
          </select>
        </label>

        <label>
          <input
            type="checkbox"
            checked={includeHistory}
            onChange={(event) => {
              setIncludeHistory(
                event.target.checked
              );

              if (
                !event.target.checked &&
                status === "Superseded"
              ) {
                setStatus("");
              }
            }}
          />

          {" "}Include historical versions
        </label>

        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            setQuery("");
            setSection("");
            setStatus("");
            setIncludeHistory(false);
          }}
        >
          Clear filters
        </button>
      </div>

      <Card title="Clarification requests">
        <p className="muted">
          {shown.length} matching
          {" "}
          {shown.length === 1
            ? "request"
            : "requests"}
        </p>

        {shown.length === 0 && (
          <Empty text="No matching clarification requests." />
        )}

        {shown.map((item) => (
          <ClarificationRecord
            key={item.id}
            item={item}
            history={history}
            compName={compName}
          />
        ))}
      </Card>
    </>
  );
}

// ==========================================
// PROJECT-SCOPED TRACKER
// ==========================================

export default function ClarificationTracker() {
  const { data } = useProject();

  return (
    <TrackerContent
      key={data.project?.id || "none"}
    />
  );
}
