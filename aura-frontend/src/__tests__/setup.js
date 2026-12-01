import "@testing-library/jest-dom/vitest";

import {
  beforeEach,
  afterEach,
  vi,
} from "vitest";

import {
  cleanup,
  configure,
} from "@testing-library/react";

import {
  api,
  csrfClient,
  clearCsrfToken,
} from "../services/apiClient";

import { clearSession } from "../services/authService";

configure({
  asyncUtilTimeout: 5000,
});

const originalApiAdapter = api.defaults.adapter;

const originalCsrfAdapter =
  csrfClient.defaults.adapter;

window.confirm = () => true;
window.scrollTo = () => {};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();

  clearSession();
  clearCsrfToken();

  api.defaults.adapter = originalApiAdapter;

  csrfClient.defaults.adapter =
    originalCsrfAdapter;
});

afterEach(() => {
  cleanup();

  vi.restoreAllMocks();

  clearSession();
  clearCsrfToken();

  localStorage.clear();
  sessionStorage.clear();

  api.defaults.adapter = originalApiAdapter;

  csrfClient.defaults.adapter =
    originalCsrfAdapter;
});