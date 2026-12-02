// the Backend address 

const API_URL = "https://localhost:7296/api/timesheet"; 

export async function api(path, method = "GET", body) {

  const options = {
    method: method
  };
  if (body !== undefined) {
    options.headers = {
      "Content-Type": "application/json"
    };

    options.body = JSON.stringify(body);
  }

  const url = API_URL + path;

  const response = await fetch(url, options);//browser function used to send http request 

  //no content , We use an Early Return because there is no JSON data to read.
  if (response.status === 204) {
    return;
  }

  let data = null;

  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.ok === false) {
    let message = `Request failed (${response.status}).`;//fallback 

    if (data) {
      if (data.message) {
        message = data.message;
      } else if (data.title) {
        message = data.title;
      }
    }

    throw new Error(message);
  }

  return data;
}