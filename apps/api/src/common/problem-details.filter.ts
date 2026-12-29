import type { ProblemDetails, ProblemIssue } from '@agenda/contracts';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

interface HttpRequestLike {
  originalUrl?: string;
  url?: string;
}

interface HttpResponseLike {
  status(code: number): HttpResponseLike;
  setHeader(name: string, value: string): HttpResponseLike;
  json(body: unknown): unknown;
}

const STATUS_META: Record<number, { type: string; title: string }> = {
  [HttpStatus.BAD_REQUEST]: { type: 'urn:agenda:error:bad-request', title: 'Bad Request' },
  [HttpStatus.UNAUTHORIZED]: { type: 'urn:agenda:error:unauthorized', title: 'Unauthorized' },
  [HttpStatus.FORBIDDEN]: { type: 'urn:agenda:error:forbidden', title: 'Forbidden' },
  [HttpStatus.NOT_FOUND]: { type: 'urn:agenda:error:not-found', title: 'Not Found' },
  [HttpStatus.CONFLICT]: { type: 'urn:agenda:error:conflict', title: 'Conflict' },
  [HttpStatus.UNPROCESSABLE_ENTITY]: {
    type: 'urn:agenda:error:unprocessable-entity',
    title: 'Unprocessable Entity',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    type: 'urn:agenda:error:too-many-requests',
    title: 'Too Many Requests',
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    type: 'urn:agenda:error:service-unavailable',
    title: 'Service Unavailable',
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractIssues(rawIssues: unknown): ProblemIssue[] | undefined {
  if (!Array.isArray(rawIssues) || rawIssues.length === 0) return undefined;
  const parsed: ProblemIssue[] = [];
  for (const item of rawIssues) {
    if (!isRecord(item) || typeof item.message !== 'string') continue;
    const issue: ProblemIssue = { message: item.message };
    if (Array.isArray(item.path)) {
      issue.path = item.path.filter(
        (segment): segment is string | number =>
          typeof segment === 'string' || typeof segment === 'number',
      );
    }
    if (typeof item.code === 'string') {
      issue.code = item.code;
    }
    parsed.push(issue);
  }
  return parsed.length > 0 ? parsed : undefined;
}

function buildProblemDetails(exception: unknown, instance: string): ProblemDetails {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const meta = STATUS_META[status] ?? {
      type: `urn:agenda:error:http-${status}`,
      title: exception.name.replace(/Exception$/, '') || 'HTTP Error',
    };
    const responseBody = exception.getResponse();

    let detail = exception.message;
    let issues: ProblemIssue[] | undefined;

    if (typeof responseBody === 'string') {
      detail = responseBody;
    } else if (isRecord(responseBody)) {
      const msg = responseBody.message;
      if (typeof msg === 'string') {
        detail = msg;
      } else if (Array.isArray(msg) && msg.every((m) => typeof m === 'string')) {
        detail = msg.join('; ');
      }
      issues = extractIssues(responseBody.issues);
    }

    return {
      type: meta.type,
      title: meta.title,
      status,
      detail,
      instance,
      ...(issues ? { issues } : {}),
    };
  }

  return {
    type: 'urn:agenda:error:internal-server-error',
    title: 'Internal Server Error',
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    detail: 'An unexpected error occurred.',
    instance,
  };
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<HttpRequestLike>();
    const response = ctx.getResponse<HttpResponseLike>();

    const problem = buildProblemDetails(exception, request.originalUrl ?? request.url ?? '/');

    if (problem.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      console.error(`[${problem.status}] ${problem.instance}`, exception);
      Sentry.captureException(exception);
    }

    response
      .status(problem.status)
      .setHeader('Content-Type', 'application/problem+json; charset=utf-8')
      .json(problem);
  }
}
