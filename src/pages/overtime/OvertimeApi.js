import axios from "axios";
import { BASE_URL, getToken } from "../../api/client.js";

export const overtimeChanged = "overtime:changed";

//using create  we define commeon configuration 
const overtimeApi = axios.create({
  baseURL: BASE_URL ? `${BASE_URL}/api/overtime` : undefined,
});

export async function api(path, method = "GET", body, signal) {
  if (!BASE_URL) {
    throw new Error("The API address is not configured. Check VITE_API_URL.");
  }

  try {
    const token = getToken();

    const response = await overtimeApi({
      url: path,
      method: method,
      data: body,
      signal: signal,//to cancel request if state changed 
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });

    if (method === "POST" && !path.startsWith("/notification-counts")) {
      window.dispatchEvent(new Event(overtimeChanged));
    }
    return response.data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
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
