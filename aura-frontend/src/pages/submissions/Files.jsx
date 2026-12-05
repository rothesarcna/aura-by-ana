import Modal from "../../components/common/Modal";
import { filterSectionRecords, sectionRoute } from "../../utils/sectionNavigation";
import { useSectionContext } from "../../components/common/SectionContextBar";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import { Card, Empty, formatDate } from "../../components/ui";

const KIND_BY_VIEW = {
  uploaded: "file",
  links: "link",
  references: "reference",
};

const ICON = {
  file: "📄",
  link: "🔗",
  reference: "📚",
};

const LABEL = {
  file: "file",
  link: "document link",
  reference: "reference material",
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "csv",
  "png",
  "jpg",
  "jpeg",
];

const ACCEPT = ALLOWED_EXTENSIONS
  .map((extension) => `.${extension}`)
  .join(",");

const EMPTY_FORM = {
  name: "",
  url: "",
  componentId: "",
};

const sameId = (a, b) =>
  String(a ?? "") === String(b ?? "");

function safeUrl(value) {
  try {
    const url = new URL(String(value || "").trim());

    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${bytes} B`;
}

function SectionOptions({ components, currentId = "" }) {
  return (
    <>
      <option value="">— Not connected —</option>

      {components
        .filter(
          (component) =>
            !component.archived ||
            sameId(component.id, currentId)
        )
        .map((component) => (
          <option
            key={component.id}
            value={component.id}
            disabled={component.archived}
          >
            {component.name}
            {component.archived ? " (Archived)" : ""}
          </option>
        ))}
    </>
  );
}

function FileRow({ f }) {
  const { data, actions, compName } = useProject();

  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState("");

  const [draft, setDraft] = useState({
    name: f.name || "",
    url: f.url || "",
    componentId: f.componentId || "",
  });

  const isSubmission = Boolean(f.isSubmission);
  const canEdit = !isSubmission && f.canEdit;
  const canDelete = !isSubmission && f.canDelete;

  const url = safeUrl(f.url);

  const execute = async (operation, message) => {
    setBusy(true);
    setError("");

    try {
      const result = await operation();

      if (result === null || result === false) {
        setError(message);
        return false;
      }

      return true;
    } catch (err) {
      setError(err.message || message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const startEditing = () => {
    setDraft({
      name: f.name || "",
      url: f.url || "",
      componentId: f.componentId || "",
    });

    setError("");
    setEditing(true);
  };

  const save = async (event) => {
    event.preventDefault();

    const name = draft.name.trim();

    if (!name || name.length > 255) {
      setError("Enter a document name of up to 255 characters.");
      return;
    }

    const nextUrl =
      f.kind === "file" ? "" : safeUrl(draft.url);

    if (f.kind !== "file" && !nextUrl) {
      setError("Enter a valid HTTP or HTTPS URL.");
      return;
    }

    const success = await execute(
      () =>
        actions.updateFile(f.id, {
          name,
          url: nextUrl,
          componentId: draft.componentId,
        }),
      "The document could not be updated."
    );

    if (success) {
      setEditing(false);
    }
  };

  const changeComponent = (event) => {
    const componentId = event.target.value;

    return execute(
      () => actions.setFileComponent(f.id, componentId),
      "The document could not be reassigned."
    );
  };

  const download = () =>
    execute(
      () => actions.downloadFile(f.id),
      "The file could not be downloaded."
    );

  const remove = async () => {
    const success = await execute(
      () => actions.removeFile(f.id),
      "The document could not be removed."
    );

    if (success) {
      setConfirmRemove(false);
    }
  };

  return (
    <div>
      <div className="file-row">
        <span className="file-icon">
          {ICON[f.kind] || "📄"}
        </span>

        <div className="file-main">
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {f.name}
            </a>
          ) : (
            <strong>{f.name}</strong>
          )}

          <small className="muted">
            {f.addedBy || "Unknown uploader"}
            {f.date && ` · ${formatDate(f.date)}`}
            {f.size && ` · ${f.size}`}
          </small>

          {isSubmission && (
            <small className="muted">
              Formal submission · Read-only
            </small>
          )}

          {isSubmission && f.componentId && (
            <Link
              to={`/dashboard/components/details?id=${f.componentId}`}
            >
              View submission history
            </Link>
          )}
        </div>

        {canEdit ? (
          <select
            value={f.componentId || ""}
            onChange={changeComponent}
            disabled={busy || editing}
            aria-label="Connected component"
          >
            <SectionOptions
              components={data.components}
              currentId={f.componentId}
            />
          </select>
        ) : (
          <small className="muted">
            {f.componentId
              ? compName(f.componentId)
              : "Not connected"}
          </small>
        )}

        {!isSubmission && f.kind === "file" && (
          <button
            type="button"
            className="btn ghost small"
            onClick={download}
            disabled={busy}
          >
            Download
          </button>
        )}

        {canEdit && (
          <button
            type="button"
            className="btn ghost small"
            onClick={startEditing}
            disabled={busy}
          >
            Edit
          </button>
        )}

        {canDelete && (
          <button
            type="button"
            className="btn ghost small"
            aria-label="Remove"
            onClick={() => setConfirmRemove(true)}
            disabled={busy}
          >
            ✕
          </button>
        )}
      </div>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {editing && (
        <Modal title="Edit supporting link" busy={busy} onClose={() => { setEditing(false); setError(""); }}>
        {error && <div className="alert error" role="alert">{error}</div>}
        <form className="form row" onSubmit={save}>
          <label>
            Document name
            <input
              value={draft.name}
              maxLength={255}
              required
              disabled={busy}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  name: event.target.value,
                })
              }
            />
          </label>

          {f.kind !== "file" && (
            <label>
              Document URL
              <input
                value={draft.url}
                maxLength={2048}
                required
                disabled={busy}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    url: event.target.value,
                  })
                }
              />
            </label>
          )}

          <label>
            Connect to component
            <select
              value={draft.componentId}
              disabled={busy}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  componentId: event.target.value,
                })
              }
            >
              <SectionOptions
                components={data.components}
                currentId={f.componentId}
              />
            </select>
          </label>

          <button
            className="btn"
            type="submit"
            disabled={busy}
          >
            {busy ? "Saving..." : "Save changes"}
          </button>

          <button
            className="btn ghost"
            type="button"
            disabled={busy}
            onClick={() => {
              setEditing(false);
              setError("");
            }}
          >
            Cancel
          </button>
        </form>
        </Modal>
      )}

      {confirmRemove && (
        <div className="alert">
          <p>
            Remove "{f.name}" from the project?
            Formal submission records will not be affected.
          </p>

          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={remove}
          >
            {busy ? "Removing..." : "Confirm removal"}
          </button>

          <button
            className="btn ghost"
            type="button"
            disabled={busy}
            onClick={() => setConfirmRemove(false)}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function AddForm({ kind }) {
  const { data, actions } = useProject();

  const {
    componentId,
    invalid,
    section,
  } = useSectionContext();

  const newFileForm = () => ({
    ...EMPTY_FORM,
    componentId,
  });

  const [form, setForm] = useState(newFileForm);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const fileInput = useRef(null);

  const patch = (key, value) =>
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

  const selectFile = (event) => {
    const selected = event.target.files?.[0];

    setError("");
    setFile(null);

    if (!selected) return;

    if (!selected.size) {
      setError("Select a non-empty file.");
      event.target.value = "";
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setError("Files cannot exceed 5 MB.");
      event.target.value = "";
      return;
    }

    const extension = selected.name
      .split(".")
      .pop()
      .toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setError("This file type is not supported.");
      event.target.value = "";
      return;
    }

    setFile(selected);
    patch("name", selected.name);
  };

  const submit = async (event) => {
    event.preventDefault();

    if (busy) return;

    setError("");

    if (invalid) {
      setError("The selected project section is unavailable.");
      return;
    }

    const name = form.name.trim();

    if (!name || name.length > 255) {
      setError("Enter a document name of up to 255 characters.");
      return;
    }

    if (kind === "file" && !file) {
      setError("Choose a file first.");
      return;
    }

    const url =
      kind === "file" ? "" : safeUrl(form.url);

    if (kind !== "file" && !url) {
      setError("Enter a valid HTTP or HTTPS URL.");
      return;
    }

    setBusy(true);

    try {
      const result = await actions.addFile({
        kind,
        name,
        url,
        file,
        componentId: componentId || form.componentId,
      });

      if (result === null || result === false) {
        setError(
          "The document could not be saved. Please check the details and try again."
        );
        return;
      }

      setForm(newFileForm());
      setFile(null);

      if (fileInput.current) {
        fileInput.current.value = "";
      }
    } catch (err) {
      setError(
        err.message || "The document could not be saved."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={`Add ${LABEL[kind]}`}>
      <form className="form row" onSubmit={submit}>
        {error && (
          <div className="alert error full" role="alert">
            {error}
          </div>
        )}

        {kind === "file" ? (
          <>
            <label>
              File
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT}
                disabled={busy}
                onChange={selectFile}
              />

              <small className="muted">
                Maximum 5 MB. Documents, spreadsheets,
                presentations, text files and images.
              </small>

              {file && (
                <small className="muted">
                  {file.name} · {formatSize(file.size)}
                </small>
              )}
            </label>

            <label>
              Document name
              <input
                value={form.name}
                maxLength={255}
                disabled={busy}
                onChange={(event) =>
                  patch("name", event.target.value)
                }
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Title
              <input
                value={form.name}
                maxLength={255}
                required
                disabled={busy}
                onChange={(event) =>
                  patch("name", event.target.value)
                }
              />
            </label>

            <label>
              URL
              <input
                value={form.url}
                maxLength={2048}
                required
                disabled={busy}
                placeholder="https://…"
                onChange={(event) =>
                  patch("url", event.target.value)
                }
              />
            </label>
          </>
        )}

        <label>
          Connect to component
          <select
            value={componentId || form.componentId}
            disabled={busy || Boolean(componentId) || invalid}
            onChange={(event) =>
              patch("componentId", event.target.value)
            }
          >
            {section ? (
              <option value={componentId}>
                {section.name}
              </option>
            ) : (
              <SectionOptions
                components={data.components}
              />
            )}
          </select>

          {section && (
            <small className="muted">
              This resource will be connected to the
              selected project section.
            </small>
          )}
        </label>

        <button
          className="btn"
          type="submit"
          disabled={busy || invalid}
        >
          {busy
            ? kind === "file"
              ? "Uploading..."
              : "Saving..."
            : "Add"}
        </button>
      </form>
    </Card>
  );
}

export default function Files({ view }) {
  const { data, permissions, error } = useProject();

  const [query, setQuery] = useState("");

    const { componentId } = useSectionContext();

  const files = filterSectionRecords(
    data.files || [],
    componentId
  );
  const components = data.components || [];

  const filtered = files.filter((file) => {
    const text = [
      file.name,
      file.url,
      file.addedBy,
      file.originalFilename,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return text.includes(query.trim().toLowerCase());
  });

  const search = (
    <Card>
      <div className="form">
        <label>
          Search documents
          <input
            value={query}
            placeholder="Search by name, URL or uploader..."
            onChange={(event) =>
              setQuery(event.target.value)
            }
          />
        </label>
      </div>
    </Card>
  );

  const serverError = error && (
    <div className="alert error" role="alert">
      {error}
    </div>
  );

  if (view === "by-component") {
    const groups = [
      ...components
        .filter(
          (component) =>
            !component.archived ||
            filtered.some((file) =>
              sameId(file.componentId, component.id)
            )
        )
        .map((component) => ({
          key: component.id,
          title: component.name,
          items: filtered.filter((file) =>
            sameId(file.componentId, component.id)
          ),
        })),

      {
        key: "none",
        title: "Not connected to a component",
        items: filtered.filter(
          (file) => !file.componentId
        ),
      },

      {
        key: "unavailable",
        title: "Unavailable sections",
        items: filtered.filter(
          (file) =>
            file.componentId &&
            !components.some((component) =>
              sameId(component.id, file.componentId)
            )
        ),
      },
    ].filter(
      (group) =>
        componentId
          ? String(group.key) === String(componentId)
          : group.key !== "unavailable" ||
            group.items.length > 0
    );

    return (
      <>
        {serverError}
        {search}

        {groups.map((group) => (
          <Card
            key={group.key}
            title={`${group.title} (${group.items.length})`}
          >
            {group.items.length ? (
              group.items.map((file) => (
                <FileRow key={file.id} f={file} />
              ))
            ) : (
              <Empty text="No files connected." />
            )}
          </Card>
        ))}
      </>
    );
  }

  const kind = KIND_BY_VIEW[view] || "file";

  const items = filtered.filter(
    (file) => file.kind === kind && !file.isSubmission
  );

  const submissions = filtered.filter(
    (file) => file.kind === kind && file.isSubmission
  );

  return (
    <>
      {serverError}

      {permissions.canAccess && (
        <AddForm
          key={`${data.project?.id}-${kind}-${componentId}`}
          kind={kind}
        />
      )}

      {search}

      <Card title={`All ${LABEL[kind]}s (${items.length})`}>
        {items.length ? (
          items.map((file) => (
            <FileRow key={file.id} f={file} />
          ))
        ) : (
          <Empty text="Nothing added yet." />
        )}
      </Card>

      {submissions.length > 0 && (
        <Card title={`Formal submissions (${submissions.length})`}>
          <p className="muted">
            Submission records are managed through their
            respective project sections.
          </p>

          {submissions.map((file) => (
            <FileRow key={file.id} f={file} />
          ))}
        </Card>
      )}
    </>
  );
}