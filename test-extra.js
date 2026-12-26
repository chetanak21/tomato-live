require('dotenv').config();
const crypto = require('crypto');
const URL = 'https://tomato-live-i4b3.onrender.com';
const near = { lat: 9 + Math.random(), lng: 76 + Math.random() };

const send = (path, body, token, headers = {}) => fetch(URL + path, {
  method: body ? 'POST' : 'GET',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...headers },
  body: body && JSON.stringify(body)
});
const call = async (...args) => (await send(...args)).json();
const sleep = s => new Promise(r => setTimeout(r, s * 1000));
const check = (name, ok) => console.log(ok ? 'PASS' : 'FAIL', name);

(async () => {
  const { riders: [a, b, silent], restaurants: [hotel], customers: [customer] } =
    await call('/api/eval/actors', { riders: 3, restaurants: 1, customers: 1, near }, '');
  // a ani b location pathavtat, silent pathavat nahi
  const ping = () => [a, b].forEach(r => call(`/api/riders/${r.id}/location`,
    { lat: near.lat + 0.002, lng: near.lng }, r.token).catch(() => {}));
  ping();
  const timer = setInterval(ping, 5000);
  const offers = async r => (await call(`/api/riders/${r.id}/offers`, null, r.token)).offers;

  console.log('65 second thamb...');
  await sleep(65);
  const order = await call('/api/orders', { restaurant_id: hotel.id, total: 100 }, customer.token,
    { 'Idempotency-Key': 'extra-' + Date.now() });
  const event = { id: crypto.randomUUID(), type: 'payment.succeeded', data: { order_id: order.id, amount: 100 } };
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
    .update(t + '.' + JSON.stringify(event)).digest('hex');
  await call('/api/payments/webhook', event, '', { 'X-Signature': `t=${t},v1=${v1}` });
  for (const status of ['ACCEPTED', 'READY'])
    await call(`/api/orders/${order.id}/status`, { status }, hotel.token);

  await sleep(5);
  const offerA = (await offers(a))[0];
  const first = offerA ? a : b, second = offerA ? b : a;
  const old = offerA || (await offers(b))[0];
  check('offer aali', !!old);
  check('shant rider la offer nahi', (await offers(silent)).length === 0);

  console.log('35 second thamb...');
  await sleep(35);
  const next = (await offers(second))[0];
  check('offer dusrya rider kade geli', !!next);
  const late = await send(`/api/riders/${first.id}/offers/${old?.offer_id}/accept`, {}, first.token);
  check('ushira accept band (409)', late.status === 409);
  const ok = await send(`/api/riders/${second.id}/offers/${next?.offer_id}/accept`, {}, second.token);
  check('dusrya rider cha accept', ok.status === 200);

  const res = await send(`/api/orders/${order.id}/track`, null, customer.token);
  const reader = res.body.getReader();
  const text = new TextDecoder().decode((await reader.read()).value);
  await reader.cancel();
  check('live tracking ani ETA', res.status === 200 && JSON.parse(text.slice(6)).eta_minutes >= 1);
  clearInterval(timer);
})();