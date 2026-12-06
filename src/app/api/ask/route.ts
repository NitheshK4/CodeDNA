import { codeDnaService } from '@/lib/services/codedna-service';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const query =
    typeof body === 'object' && body !== null && 'query' in body
      ? (body as { query: unknown }).query
      : undefined;

  if (typeof query !== 'string' || query.trim().length === 0) {
    return Response.json(
      { error: 'Field "query" must be a non-empty string.' },
      { status: 400 }
    );
  }

  if (query.trim().length > 500) {
    return Response.json(
      { error: 'Field "query" must be 500 characters or fewer.' },
      { status: 400 }
    );
  }

  const result = await codeDnaService.askCodebase(query.trim());
  return Response.json(result);
}
