
import { sameId } from "./feedbackLifecycle";

export const MAX_TASK_TITLE_LENGTH = 200;
export const MAX_TASK_DESCRIPTION_LENGTH = 5000;

export function normalizeTaskTitle(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function validateTaskTitle(value) {
  const title = String(value ?? "").trim();

  if (!normalizeTaskTitle(title)) {
    return "Enter a task title.";
  }

  if (title.length > MAX_TASK_TITLE_LENGTH) {
    return "Task titles cannot exceed 200 characters.";
  }

  return "";
}

export function validateTaskDescription(value) {
  const description = String(value ?? "");

  if (
    description.length >
    MAX_TASK_DESCRIPTION_LENGTH
  ) {
    return "Task descriptions cannot exceed 5000 characters.";
  }

  return "";
}

export function findDuplicateTask({
  tasks = [],
  projectId,
  componentId,
  title,
  excludeTaskId = null,
} = {}) {
  const normalizedTitle =
    normalizeTaskTitle(title);

  if (!normalizedTitle) {
    return null;
  }

  return (
    tasks.find((task) => {
      if (!task || task.archived) {
        return false;
      }

      if (!sameId(task.projectId, projectId)) {
        return false;
      }

      if (!sameId(task.componentId, componentId)) {
        return false;
      }

      if (
        excludeTaskId != null &&
        sameId(task.id, excludeTaskId)
      ) {
        return false;
      }

      return (
        normalizeTaskTitle(task.title) ===
        normalizedTitle
      );
    }) || null
  );
}

export function duplicateTaskMessage(title) {
  return (
    `A task named "${String(title ?? "").trim()}" ` +
    "already exists in this section. " +
    "Use the existing task or enter a different title."
  );
}

export function validateTaskDraft({
  tasks = [],
  projectId,
  componentId,
  title,
  description = "",
  excludeTaskId = null,
  previousTitle,
} = {}) {
  const titleError = validateTaskTitle(title);

  if (titleError) {
    return titleError;
  }

  const descriptionError =
    validateTaskDescription(description);

  if (descriptionError) {
    return descriptionError;
  }

  const unchangedTitle =
    excludeTaskId != null &&
    previousTitle !== undefined &&
    normalizeTaskTitle(previousTitle) ===
      normalizeTaskTitle(title);

  if (unchangedTitle) {
    return "";
  }

  const duplicate = findDuplicateTask({
    tasks,
    projectId,
    componentId,
    title,
    excludeTaskId,
  });

  if (duplicate) {
    return duplicateTaskMessage(title);
  }

  return "";
}
