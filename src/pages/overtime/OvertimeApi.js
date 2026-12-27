import axios from "axios";
import { BASE_URL } from "../../api/client.js";
import { getSelectedSessionId, reportUnauthorized } from "../../auth/session.js";

export const overtimeChanged = "overtime:changed";
export const countsChanged = "overtime:counts-changed";
export const refreshOvertimeList = "overtime:refresh-list";

//using create  we define commeon configuration 
// The session lives in HttpOnly cookies: send them, plus this tab's session id (see client.js).
const overtimeApi = axios.create({
  baseURL: BASE_URL ? `${BASE_URL}/api/overtime` : undefined,
  withCredentials: true,
});

export async function api(path, method = "GET", body, signal) {
  if (!BASE_URL) {
    throw new Error("The API address is not configured. Check VITE_API_URL.");
  }

  const sessionId = getSelectedSessionId();
  const headers = {};
  if (sessionId) headers["X-Session-Id"] = sessionId;
  // the API refuses changes without this header (CSRF protection)
  if (method !== "GET") headers["X-CSRF"] = "1";

  try {
    const response = await overtimeApi({
      url: path,
      method: method,
      data: body,
      signal: signal,//to cancel request if state changed 
      headers,
    });

    if (method === "POST" && !path.startsWith("/notification-counts")) {
      window.dispatchEvent(new Event(overtimeChanged));
    }
    return response.data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    if (error.response?.status === 401) {
      reportUnauthorized(sessionId);
      throw new Error("Your session has expired. Please log in again.", { cause: error });
    }

    throw new Error(
      error.response?.data?.message || error.message || "Something went wrong.",
      { cause: error },
      /* { cause: error }, ::: It attaches the original Axios error to the newly created error, 
      preserving its original information for debugging.
      Without it, you may lose useful information such as the HTTP status code, Axios request configuration and original stack trace. */
    );
  }
}
