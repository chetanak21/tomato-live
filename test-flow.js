require('dotenv').config();
const crypto = require('crypto');
const URL = 'http://localhost:3000';

async function call(path, body, token, headers = {}) {
  const res = await fetch(URL + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...headers },
    body: body && JSON.stringify(body)
  });
  const out = await res.json();
  console.log(res.status, path, JSON.stringify(out.token ? { token: 'ok' } : out));
  return out;
}
const login = async email =>
  (await call('/api/auth/login', { email, password: 'test123' })).token;

(async () => {
  const customer = await login('test@test.com');
  const hotel = await login('hotel@test.com');
  const rider = await login('rider@test.com');

  await call('/api/riders/3/location', { lat: 18.52, lng: 73.85 }, rider);
  const order = await call('/api/orders', { restaurant_id: 2, total: 250 }, customer,
    { 'Idempotency-Key': 'flow-' + Date.now() });

  const event = { id: 'evt_' + Date.now(), type: 'payment.succeeded',
    data: { order_id: order.id, amount: 250 } };
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
    .update(t + '.' + JSON.stringify(event)).digest('hex');
  await call('/api/payments/webhook', event, '', { 'X-Signature': `t=${t},v1=${v1}` });

  const status = (s, who) => call(`/api/orders/${order.id}/status`, { status: s }, who);
  await status('ACCEPTED', hotel);
  await status('READY', hotel);

  await new Promise(r => setTimeout(r, 4000));
  const { offers } = await call('/api/riders/3/offers', null, rider);
  const offer = offers.find(o => o.order_id === order.id);
  if (!offer) return console.log('Offer aali nahi');
  await call(`/api/riders/3/offers/${offer.offer_id}/accept`, {}, rider);

  // live tracking test
  const res = await fetch(`${URL}/api/orders/${order.id}/track`,
    { headers: { Authorization: 'Bearer ' + customer } });
  const reader = res.body.getReader();
  console.log('TRACK', res.status, new TextDecoder().decode((await reader.read()).value));
  await reader.cancel();

  await status('PICKED_UP', rider);
  await status('DELIVERED', rider);
})();