import { assertActiveTab } from '../auth/activeTab.js';

export class AuthApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

function validateUser(user) {
  if (!user || (user.role !== null && user.role !== 'Admin') ||
      typeof user.fullName !== 'string' || !user.fullName.trim() ||
      typeof user.email !== 'string' || user.id == null ||
      typeof user.isManager !== 'boolean' || typeof user.isActive !== 'boolean') {
    throw new AuthApiError('The server returned unexpected user details. Please contact support.');
  }
  if (!user.isActive) throw new AuthApiError('Your account is inactive. Contact your administrator.', 403);
  return user;
}

async function passwordSetupError(path, response) {
  const { status } = response;
  if (status >= 500) return 'The server is temporarily unavailable. Please try again.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status === 400 && path === 'password-setup/verify-otp') {
    return 'That code is invalid, has expired, or has reached the attempt limit. Check the code or request a new one.';
  }
  if (status === 400 && path === 'password-setup/set-password') {
    const problem = await response.json().catch(() => null);
    if (problem?.message === 'reCAPTCHA verification failed.') {
      return 'reCAPTCHA verification failed. Complete the checkbox again and retry.';
    }
    if (problem?.message === 'OTP verification is required or has expired.') {
      return 'Your email verification has expired. Start again and request a new code.';
    }
  }
  return 'The request could not be completed. Check your details and try again.';
}

async function request(path, { token, body, signal, method = body ? 'POST' : 'GET' } = {}) {
  if (token) assertActiveTab();
  const baseUrl = (import.meta.env?.VITE_API_URL || globalThis.process?.env?.VITE_API_URL)?.replace(/\/+$/, '');
  if (!baseUrl) throw new AuthApiError('The API address is not configured. Contact your administrator.');
  let response;
  try {
    response = await fetch(`${baseUrl}/api/auth/${path}`, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: signal ?? AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new AuthApiError('Unable to reach the server. Check your connection and try again.');
  }
  if (!response.ok && path.startsWith('password-setup/')) {
    throw new AuthApiError(await passwordSetupError(path, response), response.status);
  }
  if (response.status === 401) throw new AuthApiError(path === 'login' ? 'The email or password is incorrect.' : 'Your session has expired. Please log in again.', 401);
  if (response.status === 403) throw new AuthApiError('Access denied. Contact your administrator.', 403);
  if (!response.ok) throw new AuthApiError(response.status >= 500 ? 'The server is temporarily unavailable. Please try again.' : 'The request could not be completed. Please try again.', response.status);
  if (path === 'logout') {
    if (response.status === 204) return;
    throw new AuthApiError('The server did not confirm logout. Please try again.');
  }
  try { return await response.json(); }
  catch { throw new AuthApiError('The server returned an unexpected response. Please try again.'); }
}

export async function loginRequest(email, password) {
  const data = await request('login', { body: { email, password } });
  if (typeof data?.token !== 'string' || !data.token.trim()) throw new AuthApiError('The server did not return a valid session. Please try again.');
  return { token: data.token, user: validateUser(data.user) };
}

export async function getCurrentUser(token, signal) {
  const data = await request('me', { token, signal });
  return validateUser(data?.user ?? data);
}

export function logoutRequest(token) {
  return request('logout', { token, method: 'POST' });
}

export function requestPasswordSetupOtp(email, signal) {
  return request('password-setup/request-otp', { body: { email }, signal });
}

export async function verifyPasswordSetupOtp(email, otp, signal) {
  const result = await request('password-setup/verify-otp', { body: { email, otp }, signal });
  if (typeof result?.verificationGrant !== 'string' || !/^[0-9A-F]{64}$/.test(result.verificationGrant)) {
    throw new AuthApiError('Email verification could not be completed. Request a new code and try again.');
  }
  return result.verificationGrant;
}

export function setEmployeePassword(email, password, confirmPassword, recaptchaToken, verificationGrant, signal) {
  return request('password-setup/set-password', {
    body: { email, password, confirmPassword, recaptchaToken, verificationGrant },
    signal,
  });
}
