import { adminRequest } from './adminRequest.js';

// GET /api/email-logs (Admin only): the last 100 Performance email attempts, newest first.
// Each row: { id, recipientEmployeeCode, recipientName, recipientEmail, subject,
//             relatedAction, status: 'Sent' | 'Failed', errorMessage, sentAt (UTC) }
export async function listEmailLogs(signal) {
  const data = await adminRequest('email-logs', { signal });
  if (!Array.isArray(data) || !data.every(row => row?.id != null && typeof row.subject === 'string' &&
      typeof row.relatedAction === 'string' && (row.status === 'Sent' || row.status === 'Failed') &&
      typeof row.sentAt === 'string')) {
    throw new Error('Unexpected email log response.');
  }
  return data;
}
