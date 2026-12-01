
import {
  api,
  errorMessage,
  clearCsrfToken,
} from "./apiClient";

let currentUser = null;

/* ---------- Authentication state ---------- */

function saveSession(user) {
  currentUser = user ?? null;
  return currentUser;
}

export function getCurrentUser() {
  return currentUser;
}

export function clearSession() {
  currentUser = null;
  clearCsrfToken();
}

/* ---------- Registration ---------- */

export async function registerStudent(userData) {
  try {
    const {
      fullName,
      studentId,
      email,
      course,
      password,
      adviserCode,
    } = userData;

    const response = await api.post(
      "/auth/register",
      {
        fullName: fullName.trim(),
        studentId: studentId.trim(),
        email: email.trim().toLowerCase(),
        course: course.trim(),
        password,
      },
      {
        params: adviserCode
          ? { adviserCode }
          : {},
      }
    );

    return response.data;
  } catch (error) {
    throw new Error(errorMessage(error));
  }
}

/* ---------- Login ---------- */

export async function loginStudent(identifier, password) {
  try {
    const response = await api.post("/auth/login", {
      identifier: identifier.trim(),
      password,
    });

    clearCsrfToken();

    return saveSession(response.data);
  } catch (error) {
    if (error.response?.status === 401) {
      throw new Error(
        "Invalid email, student ID, or password."
      );
    }

    throw new Error(errorMessage(error));
  }
}

/* ---------- Restore session ---------- */

export async function restoreSession() {
  try {
    const response = await api.get("/auth/me");

    return saveSession(response.data);
  } catch (error) {
    clearSession();

    if (error.response?.status === 401) {
      return null;
    }

    throw new Error(errorMessage(error));
  }
}

/* ---------- Logout ---------- */

export async function logout() {
  try {
    await api.post("/auth/logout");

    clearSession();
  } catch (error) {
    if (error.response?.status === 401) {
      clearSession();
      return;
    }

    throw new Error(errorMessage(error));
  }
}

/* ---------- Profile management ---------- */

export async function updateProfile({
  fullName,
  email,
  studentId,
}) {
  if (!getCurrentUser()) {
    throw new Error("You must sign in first.");
  }

  try {
    const response = await api.put("/auth/profile", {
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      studentId: studentId.trim(),
    });

    return saveSession(response.data);
  } catch (error) {
    throw new Error(errorMessage(error));
  }
}

/* ---------- Password management ---------- */

export async function changePassword(current, next) {
  if (!getCurrentUser()) {
    throw new Error("You must sign in first.");
  }

  if (!current) {
    throw new Error("Current password is required.");
  }

  if (!next || next.length < 8) {
    throw new Error(
      "New password must be at least 8 characters."
    );
  }

  if (current === next) {
    throw new Error(
      "New password must differ from your current password."
    );
  }

  try {
    await api.put("/auth/change-password", {
      currentPassword: current,
      newPassword: next,
    });
  } catch (error) {
    throw new Error(errorMessage(error));
  }

  // Reload the actual database-backed user,
  // including the password change timestamp.

  const updatedUser = await restoreSession();

  if (!updatedUser) {
    throw new Error(
      "Password changed. Please sign in again."
    );
  }

  return updatedUser;
}

/* ---------- Account deletion ---------- */

export async function deleteAccount() {
  throw new Error(
    "Account deletion is not available yet."
  );
}
