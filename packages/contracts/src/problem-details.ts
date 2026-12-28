export interface ProblemIssue {
  path?: Array<string | number>;
  message: string;
  code?: string;
}

/** RFC 9457 Problem Details error payload (`application/problem+json`). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  issues?: ProblemIssue[];
}
