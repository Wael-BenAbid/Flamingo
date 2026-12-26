import * as functions from 'firebase-functions/v1';

export function getRequestOrigin(req: functions.https.Request): string {
  const origin = req.headers.origin;
  return typeof origin === 'string' && origin.trim() ? origin.trim() : '*';
}

export function setCorsHeaders(req: functions.https.Request, res: functions.Response): void {
  const origin = getRequestOrigin(req);
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Max-Age', '3600');
}

export function parseBody(req: functions.https.Request): any {
  if (req && req.body && typeof req.body === 'object') {
    return req.body;
  }

  if (req && typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch (_error) {
      return {};
    }
  }

  return {};
}