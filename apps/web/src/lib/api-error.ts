import type { ProblemDetails } from '@agenda/contracts';

export class ApiError extends Error {
  readonly status: number;
  readonly type?: string;

  constructor(message: string, status: number, type?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (type !== undefined) {
      this.type = type;
    }
  }
}

/** Reads an RFC 9457 Problem Details payload and returns a safe Error instance. */
export async function toApiError(response: Response, fallback: string): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  if (
    contentType.includes('application/problem+json') ||
    contentType.includes('application/json')
  ) {
    try {
      const body = (await response.json()) as Partial<ProblemDetails>;
      if (typeof body.detail === 'string' && body.detail.trim().length > 0) {
        return new ApiError(body.detail, response.status, body.type);
      }
    } catch {
      // Fall through to generic fallback when the body cannot be parsed.
    }
  }
  return new ApiError(fallback, response.status);
}
