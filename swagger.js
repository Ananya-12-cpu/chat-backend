const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'AI Chat API',
      version: '1.0.0',
      description: 'Stateless API that streams replies from an OpenAI-compatible model.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Local dev server' }],
    paths: {
      '/health': {
        get: { summary: 'Health check', responses: { 200: { description: 'Server is up' } } },
      },
      '/api/chat': {
        post: {
          summary: 'Send the conversation; the reply is streamed as Server-Sent Events',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['messages'],
                  properties: {
                    messages: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['role', 'content'],
                        properties: {
                          role: { type: 'string', enum: ['user', 'assistant'] },
                          content: { type: 'string' },
                        },
                      },
                      example: [{ role: 'user', content: 'Hello!' }],
                    },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Event stream' },
            400: { description: 'Invalid messages' },
            429: { description: 'Rate limited' },
            503: { description: 'AI not configured' },
          },
        },
      },
    },
  },
  apis: [],
};

module.exports = swaggerJsdoc(options);
