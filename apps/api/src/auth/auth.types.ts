export interface AuthUser {
  sub: string;
  email: string;
  name: string;
  preferredUsername?: string | undefined;
}

export interface TokenVerifier {
  verify(token: string): Promise<AuthUser>;
}

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');
