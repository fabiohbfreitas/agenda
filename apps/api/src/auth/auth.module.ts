import { Global, Module } from '@nestjs/common';

import { TOKEN_VERIFIER } from './auth.types.js';
import { JwksTokenVerifier } from './jwks-token-verifier.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@Global()
@Module({
  providers: [
    {
      provide: TOKEN_VERIFIER,
      useClass: JwksTokenVerifier,
    },
    JwtAuthGuard,
  ],
  exports: [TOKEN_VERIFIER, JwtAuthGuard],
})
export class AuthModule {}
