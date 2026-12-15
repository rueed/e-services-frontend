import axios from "axios";

//using create  we define commeon configuration 
const overtimeApi = axios.create({
  baseURL: "http://localhost:5126/api/overtime",
});

export async function api(path, method = "GET", body, signal) {
  try {
    const token = localStorage.getItem("token");

    const response = await overtimeApi({
      url: path,
      method: method,
      data: body,
      signal: signal,//to cancel request if state changed 
      headers: {
        Authorization: `Bearer ${token}`,// sent to the backend to determine the user's permissions
      },
    });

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
