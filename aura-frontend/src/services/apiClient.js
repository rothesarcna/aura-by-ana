import axios from "axios";

export const API_BASE =
  import.meta.env.VITE_API_BASE || "http://localhost:8080/api";

/* =========================================================
   MAIN API CLIENT
   ========================================================= */

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 30000,
});

/* Retained for compatibility with existing modules. */
export const isRemoteUser = (user) =>
  /^\d+$/.test(String(user?.id ?? ""));

/* =========================================================
   CSRF CLIENT
   ========================================================= */

// Exported so the test infrastructure can mock CSRF requests.
export const csrfClient = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 30000,
});

let csrfToken = null;
let csrfHeaderName = "X-CSRF-TOKEN";
let csrfRequest = null;
let csrfGeneration = 0;

/* =========================================================
   CSRF TOKEN MANAGEMENT
   ========================================================= */

export function clearCsrfToken() {
  csrfGeneration += 1;
  csrfToken = null;
  csrfRequest = null;
}

export async function getCsrfToken() {
  if (csrfToken) {
    return csrfToken;
  }

  if (!csrfRequest) {
    const generation = csrfGeneration;

    const pending = csrfClient
      .get("/auth/csrf")
      .then(({ data }) => {
        if (!data?.token || !data?.headerName) {
          throw new Error("Invalid CSRF response.");
        }

        if (generation !== csrfGeneration) {
          throw new Error("Session changed. Please retry.");
        }

        csrfToken = data.token;
        csrfHeaderName = data.headerName;

        return csrfToken;
      })
      .finally(() => {
        if (csrfRequest === pending) {
          csrfRequest = null;
        }
      });

    csrfRequest = pending;
  }

  return csrfRequest;
}

/* =========================================================
   REQUEST INTERCEPTOR
   ========================================================= */

api.interceptors.request.use(async (config) => {
  const method = (config.method || "get").toUpperCase();

  const requiresCsrf = !["GET", "HEAD", "OPTIONS"].includes(
    method
  );

  if (requiresCsrf) {
    const token = await getCsrfToken();

    config.headers[csrfHeaderName] = token;
  }

  return config;
});

/* =========================================================
   RESPONSE INTERCEPTOR
   ========================================================= */

api.interceptors.response.use(
  (response) => {
    const url = response.config?.url || "";

    // Authentication changes invalidate the cached CSRF token.
    if (url === "/auth/login" || url === "/auth/logout") {
      clearCsrfToken();
    }

    return response;
  },

  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";

    // Notify AuthContext when the authenticated session expires.
    if (status === 401 && url !== "/auth/login") {
      clearCsrfToken();

      window.dispatchEvent(
        new Event("aura:session-expired")
      );
    }

    return Promise.reject(error);
  }
);

/* =========================================================
   CENTRALIZED ERROR HANDLING
   ========================================================= */

export function errorMessage(error) {
  if (error?.response) {
    const status = error.response.status;
    const message = error.response.data?.error;

    if (typeof message === "string" && message.trim()) {
      return message;
    }

    if (status === 400) {
      return "Invalid request. Please check your input.";
    }

    if (status === 401) {
      return "Your session has expired. Please sign in again.";
    }

    if (status === 403) {
      return "Access denied or security token expired.";
    }

    if (status === 404) {
      return "The requested resource was not found.";
    }

    if (status === 409) {
      return "The request conflicts with existing data.";
    }

    if (status >= 500) {
      return "The server encountered an error. Please try again.";
    }

    return `The server rejected the request (${status}).`;
  }

  if (error?.code === "ECONNABORTED") {
    return "The request timed out. Please try again.";
  }

  if (error?.request) {
    return "Cannot reach the AURA server. Check your connection and try again.";
  }

  return error?.message || "Something went wrong.";
}