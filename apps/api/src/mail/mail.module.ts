import { Global, Module } from '@nestjs/common';

import { MAILER_SERVICE, SmtpMailerService } from './mailer.service.js';

@Global()
@Module({
  providers: [
    {
      provide: MAILER_SERVICE,
      useClass: SmtpMailerService,
    },
  ],
  exports: [MAILER_SERVICE],
})
export class MailModule {}
