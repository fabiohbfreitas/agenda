import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';

import type { AuthUser, TokenVerifier } from './auth.types.js';

@Injectable()
export class JwksTokenVerifier implements TokenVerifier {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor() {
    this.issuer = process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/agenda';
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/protocol/openid-connect/certs`));
  }

  async verify(token: string): Promise<AuthUser> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
      });

      if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
        throw new UnauthorizedException('Token is missing required claims');
      }

      const name =
        typeof payload.name === 'string' && payload.name.trim().length > 0
          ? payload.name
          : typeof payload.preferred_username === 'string'
            ? payload.preferred_username
            : payload.email;

      return {
        sub: payload.sub,
        email: payload.email,
        name,
        ...(typeof payload.preferred_username === 'string'
          ? { preferredUsername: payload.preferred_username }
          : {}),
      };
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
