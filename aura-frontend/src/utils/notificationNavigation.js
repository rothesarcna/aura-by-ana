
import {
  sameSectionId,
  resolveSection,
  sectionRoute,
  sectionDetailsRoute,
} from "./sectionNavigation";

const TYPE_DESTINATIONS = {
  NEW_FEEDBACK: "/dashboard/feedback/all",
  CLARIFICATION: "/dashboard/feedback/clarifications",
  CLARIFICATION_PENDING: "/dashboard/feedback/clarifications",

  TASK_ASSIGNED: "/dashboard/team/tasks",
  TASK_OVERDUE: "/dashboard/team/tasks",
  TASK_DUE_SOON: "/dashboard/team/tasks",

  DEADLINE: "/dashboard/components/list",
  SECTION_OVERDUE: "/dashboard/components/list",

  STATUS_CHANGED: "/dashboard/revisions/pending",
  WORK_SUBMITTED: "/dashboard/revisions/submitted",
  WORK_RESUBMITTED: "/dashboard/revisions/resubmitted",

  DOCUMENT_ADDED: "/dashboard/files/uploaded",
  DOCUMENT_UPLOADED: "/dashboard/files/uploaded",
  DOCUMENT_UPDATED: "/dashboard/files/uploaded",
  DOCUMENT_REMOVED: "/dashboard/files/uploaded",

  MEMBER_ADDED: "/dashboard/team/members",
  MEMBER_REACTIVATED: "/dashboard/team/members",
  MEMBER_UPDATED: "/dashboard/team/members",
  MEMBER_REMOVED: "/dashboard/team/members",
};

const CATEGORY_DESTINATIONS = {
  feedback: "/dashboard/feedback/all",
  reminder: "/dashboard/team/tasks",
  deadline: "/dashboard/components/list",
  approval: "/dashboard/revisions/pending",
  team: "/dashboard/history/timeline",
};

const RESOURCE_DESTINATIONS = {
  file: "/dashboard/files/uploaded",
  link: "/dashboard/files/links",
  reference: "/dashboard/files/references",
};

export function notificationFallback(notification = {}) {
  return (
    TYPE_DESTINATIONS[notification.type] ||
    CATEGORY_DESTINATIONS[notification.category] ||
    "/dashboard/overview"
  );
}

function belongsToProject(record, projectId) {
  return Boolean(
    record &&
      (
        record.projectId == null ||
        sameSectionId(record.projectId, projectId)
      )
  );
}

function findRecord(records, id, projectId) {
  if (!Array.isArray(records) || !id) {
    return null;
  }

  return (
    records.find(
      (record) =>
        !record.archived &&
        record.active !== false &&
        belongsToProject(record, projectId) &&
        sameSectionId(record.id, id)
    ) || null
  );
}

export function resolveNotificationDestination(
  notification = {},
  data = {},
  selectedProjectId
) {
  const fallback = notificationFallback(notification);

  if (!notification.projectId) {
    return "/dashboard/overview";
  }

  if (
    !sameSectionId(
      notification.projectId,
      selectedProjectId
    )
  ) {
    return "/dashboard/overview";
  }

  const { targetType, targetId } = notification;

  if (!targetType || !targetId) {
    return fallback;
  }

  const components = (
    data.components || []
  ).filter((component) =>
    belongsToProject(component, selectedProjectId)
  );

  const activeSection = (id) =>
    resolveSection(components, id);

  const record = (records) =>
    findRecord(
      records,
      targetId,
      selectedProjectId
    );

  switch (targetType) {
    case "SECTION": {
      const section = activeSection(targetId);

      return section
        ? sectionDetailsRoute(section.id)
        : fallback;
    }

    case "FEEDBACK": {
      const feedback = record(data.feedback);

      if (
        !feedback ||
        feedback.status === "Superseded"
      ) {
        return fallback;
      }

      const section = activeSection(
        feedback.componentId
      );

      if (!section) {
        return fallback;
      }

      const params = new URLSearchParams({
        id: String(feedback.id),
        componentId: String(section.id),
      });

      return `/dashboard/feedback/details?${params}`;
    }

    case "TASK": {
      const task = record(data.tasks);

      const section = activeSection(
        task?.componentId
      );

      return section
        ? sectionRoute(
            "/dashboard/team/tasks",
            section.id
          )
        : fallback;
    }

    case "SUBMISSION": {
      const submission = record(data.submissions);

      const section = activeSection(
        submission?.componentId
      );

      return section
        ? sectionDetailsRoute(section.id)
        : fallback;
    }

    case "RESOURCE": {
      const resource = record(data.files);

      if (!resource) {
        return fallback;
      }

      const path =
        RESOURCE_DESTINATIONS[resource.kind] ||
        fallback;

      if (!resource.componentId) {
        return path;
      }

      const section = activeSection(
        resource.componentId
      );

      return section
        ? sectionRoute(path, section.id)
        : path;
    }

    case "MEMBER":
      return "/dashboard/team/members";

    default:
      return fallback;
  }
}
