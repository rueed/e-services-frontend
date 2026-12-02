import { apiRequest } from "../../api/client.js";

export function api(path, method = "GET", body, signal) {
  const options = { method };

  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  if (signal) {
    options.signal = signal;
  }

  return apiRequest(`/api/timesheet${path}`, options);
}
