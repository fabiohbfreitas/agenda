import {
  bookingScopeSchema,
  createBookingSchema,
  dateOverrideSchema,
  rescheduleBookingSchema,
  setAvailabilitySchema,
  slotsQuerySchema,
  updateProfileSchema,
} from '@agenda/contracts';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';

type SchemaObject = NonNullable<NonNullable<OpenAPIObject['components']>['schemas']>[string];

function toOpenApiSchema(schema: z.ZodType): SchemaObject {
  const jsonSchema = z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema as SchemaObject;
}

const problemDetailsSchema: SchemaObject = {
  type: 'object',
  required: ['type', 'title', 'status', 'detail', 'instance'],
  properties: {
    type: { type: 'string', example: 'urn:agenda:error:conflict' },
    title: { type: 'string', example: 'Conflict' },
    status: { type: 'integer', example: 409 },
    detail: { type: 'string', example: 'This time slot is no longer available' },
    instance: { type: 'string', example: '/public/demo/bookings' },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        required: ['message'],
        properties: {
          path: {
            type: 'array',
            items: { oneOf: [{ type: 'string' }, { type: 'integer' }] },
          },
          message: { type: 'string' },
          code: { type: 'string' },
        },
      },
    },
  },
};

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const serverUrl =
    process.env.RENDER_EXTERNAL_URL ?? `http://localhost:${process.env.PORT ?? 3001}`;

  const config = new DocumentBuilder()
    .setTitle('Agenda API')
    .setDescription(
      'Scheduling API with availability rules, date overrides, real-time SSE updates, RFC 5545 .ics invites, and RFC 9457 Problem Details error responses.',
    )
    .setVersion('1.0.0')
    .addServer(serverUrl)
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'oidc')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  document.components = {
    ...document.components,
    schemas: {
      ...document.components?.schemas,
      ProblemDetails: problemDetailsSchema,
      UpdateProfileInput: toOpenApiSchema(updateProfileSchema),
      SetAvailabilityInput: toOpenApiSchema(setAvailabilitySchema),
      DateOverrideInput: toOpenApiSchema(dateOverrideSchema),
      SlotsQuery: toOpenApiSchema(slotsQuerySchema),
      CreateBookingInput: toOpenApiSchema(createBookingSchema),
      RescheduleBookingInput: toOpenApiSchema(rescheduleBookingSchema),
      BookingScope: toOpenApiSchema(bookingScopeSchema),
    },
  };

  return document;
}

export function setupOpenApi(app: INestApplication): OpenAPIObject {
  const document = createOpenApiDocument(app);
  const httpAdapter = app.getHttpAdapter();

  httpAdapter.get('/openapi.json', (_req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(document));
  });

  app.use(
    '/docs',
    apiReference({
      url: '/openapi.json',
      theme: 'default',
    }),
  );

  return document;
}
