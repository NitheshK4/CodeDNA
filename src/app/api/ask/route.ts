import { codeDnaService } from '@/lib/services/codedna-service';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const DISALLOWED_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return Response.json(
      { error: 'Request body must be a JSON object.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const query = 'query' in body ? (body as { query: unknown }).query : undefined;

  if (typeof query !== 'string' || query.trim().length === 0) {
    return Response.json(
      { error: 'Field "query" must be a non-empty string.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (DISALLOWED_CONTROL_CHARS.test(query)) {
    return Response.json(
      { error: 'Field "query" contains unsupported control characters.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (query.length > 2000 || query.trim().length > 500) {
    return Response.json(
      { error: 'Field "query" must be 500 characters or fewer.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const result = await codeDnaService.askCodebase(query.trim(), {
    simulateDelay: false,
  });
  return Response.json(result, { headers: NO_STORE_HEADERS });
}
