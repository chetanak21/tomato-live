const URL = 'https://tomato-live-i4b3.onrender.com';

async function call(path, body, token, headers = {}) {
  const res = await fetch(URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...headers },
    body: JSON.stringify(body)
  });
  return { code: res.status, data: await res.json() };
}
const check = (name, r, code) =>
  console.log(r.code === code ? 'PASS' : 'FAIL', name, r.code);
const login = async email =>
  (await call('/api/auth/login', { email, password: 'test123' })).data.token;

(async () => {
  const customer = await login('test@test.com');
  const hotel = await login('hotel@test.com');
  const key = { 'Idempotency-Key': 'rules-' + Date.now() };
  const body = { restaurant_id: 2, total: 100 };

  const first = await call('/api/orders', body, customer, key);
  check('order banla', first, 201);
  const again = await call('/api/orders', body, customer, key);
  check('duplicate nahi', again, 200);

  const path = `/api/orders/${first.data.id}/status`;
  check('PLACED -> DELIVERED band', await call(path, { status: 'DELIVERED' }, hotel), 409);
  check('payment shivay ACCEPT band', await call(path, { status: 'ACCEPTED' }, hotel), 409);
  check('customer cancel', await call(path, { status: 'CANCELLED' }, customer), 200);
  check('cancel nantar ACCEPT band', await call(path, { status: 'ACCEPTED' }, hotel), 409);

  const fake = { 'X-Signature': `t=${Math.floor(Date.now() / 1000)},v1=abc` };
  check('khota payment band', await call('/api/payments/webhook', {}, '', fake), 401);
  check('customer rider banu shakat nahi',
    await call('/api/riders/3/location', { lat: 1, lng: 1 }, customer), 403);
})();