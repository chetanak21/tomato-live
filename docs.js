const swagger = require('swagger-ui-express');

const paths = {};
// ek line = ek API: method, path, mahiti, body cha example
function add(method, path, summary, body, headers = []) {
  const params = [...path.matchAll(/{(\w+)}/g)].map(m => ({ in: 'path', name: m[1] }))
    .concat(headers.map(name => ({ in: 'header', name })))
    .map(p => ({ ...p, required: true, schema: { type: 'string' } }));
  paths[path] = { [method]: {
    summary, parameters: params,
    requestBody: body && { content: { 'application/json': { schema: { type: 'object' }, example: body } } },
    responses: { 200: { description: 'OK' } }
  } };
}

add('post', '/api/auth/register', 'Register', { email: 'a@b.com', password: 'test123', role: 'customer' });
add('post', '/api/auth/login', 'Login, returns JWT', { email: 'a@b.com', password: 'test123' });
add('post', '/api/orders', 'Place order (customer)', { restaurant_id: 2, total: 250 }, ['Idempotency-Key']);
add('get', '/api/orders/{id}', 'Get order');
add('post', '/api/orders/{id}/status', 'Change order status', { status: 'ACCEPTED' });
add('get', '/api/orders/{id}/track', 'Live tracking (SSE)');
add('post', '/api/riders/{id}/location', 'Rider location ping', { lat: 18.52, lng: 73.85 });
add('get', '/api/riders/{id}/offers', 'Pending offers');
add('post', '/api/riders/{id}/offers/{offerId}/accept', 'Accept offer');
add('post', '/api/payments/webhook', 'Signed payment webhook',
  { id: 'evt_1', type: 'payment.succeeded', data: { order_id: 1, amount: 250 } }, ['X-Signature']);
add('post', '/api/eval/actors', 'Create test actors',
  { riders: 1, restaurants: 1, customers: 1, near: { lat: 18.52, lng: 73.85 }, rider_capacity: 2 });


add('post', '/api/support/ask', 'AI support (customer)', { question: 'Where is my order?' });
add('get', '/api/admin/delays', 'Delayed orders with reason (admin)');  
const spec = {
  openapi: '3.0.0',
  info: { title: 'Tomato Live API', version: '1.0.0' },
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
  security: [{ bearer: [] }],
  paths
};

module.exports = [swagger.serve, swagger.setup(spec)];