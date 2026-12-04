import { api } from "./apiClient";

const sid = (value) =>
  value === null || value === undefined
    ? ""
    : String(value);

const data = (promise) =>
  promise.then((response) => response.data);

const projectPath = (projectId) =>
  `/projects/${projectId}/invitations`;

const invitationPath = (invitationId) =>
  `/invitations/${invitationId}`;

export const INVITATION_STATUS = Object.freeze({
  PENDING: "PENDING",
  ACCEPTED: "ACCEPTED",
  DECLINED: "DECLINED",
  CANCELLED: "CANCELLED",
});

export const mapInvitation = (invitation) => ({
  id: sid(invitation.id),
  projectId: sid(invitation.projectId),
  projectTitle: invitation.projectTitle || "",
  invitedById: sid(invitation.invitedById),
  invitedByName: invitation.invitedByName || "",
  recipientId: sid(invitation.recipientId),
  recipientName: invitation.recipientName || "",
  recipientEmail: invitation.recipientEmail || "",
  status: invitation.status || "",
  createdAt: invitation.createdAt || null,
  respondedAt: invitation.respondedAt || null,
});

export const invitationApi = {
  listProjectInvitations: (projectId) =>
    data(
      api.get(projectPath(projectId))
    ).then((list) => list.map(mapInvitation)),

  inviteInstructor: (projectId, email) =>
    data(
      api.post(projectPath(projectId), {
        email: String(email || "").trim(),
      })
    ).then(mapInvitation),

  listIncomingInvitations: () =>
    data(
      api.get("/invitations/incoming")
    ).then((list) => list.map(mapInvitation)),

  acceptInvitation: (invitationId) =>
    data(
      api.post(`${invitationPath(invitationId)}/accept`)
    ).then(mapInvitation),

  declineInvitation: (invitationId) =>
    data(
      api.post(`${invitationPath(invitationId)}/decline`)
    ).then(mapInvitation),

  cancelInvitation: (invitationId) =>
    data(
      api.post(`${invitationPath(invitationId)}/cancel`)
    ).then(mapInvitation),
};
