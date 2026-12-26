require('dotenv').config();
const crypto = require('crypto');
const URL = 'https://tomato-live-i4b3.onrender.com';
const RIDERS = Number(process.argv[2] || 20), ORDERS = Number(process.argv[3] || 40);
const near = { lat: 19 + Math.random(), lng: 73 + Math.random() }; // navin jaga

async function call(path, body, token, headers = {}) {
  const res = await fetch(URL + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...headers },
    body: body && JSON.stringify(body)
  });
  return { ok: res.ok, data: await res.json() };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// ekach veli 10 kaam
async function batch(list, work) {
  for (let i = 0; i < list.length; i += 10) await Promise.all(list.slice(i, i + 10).map(work));
}

async function makeOrder(hotel, customer, n) {
  const order = (await call('/api/orders', { restaurant_id: hotel.id, total: 100 }, customer.token,
    { 'Idempotency-Key': 'sim-' + Date.now() + '-' + n })).data;
  const event = { id: crypto.randomUUID(), type: 'payment.succeeded', data: { order_id: order.id, amount: 100 } };
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
    .update(t + '.' + JSON.stringify(event)).digest('hex');
  await call('/api/payments/webhook', event, '', { 'X-Signature': `t=${t},v1=${v1}` });
  for (const status of ['ACCEPTED', 'READY'])
    await call(`/api/orders/${order.id}/status`, { status }, hotel.token);
}

(async () => {
  const { data } = await call('/api/eval/actors', { riders: RIDERS, restaurants: 1, customers: 1, near }, '');
   console.log(data.error || 'actors ok');
  const { riders, restaurants: [hotel], customers: [customer] } = data;
  const ping = () => batch(riders, r => call(`/api/riders/${r.id}/location`, near, r.token))
    .catch(e => console.log(e.message));
  const timer = setInterval(ping, 5000);

  console.log('Orders banvtoy...');
  await batch([...Array(ORDERS).keys()], n => makeOrder(hotel, customer, n));

  const owner = new Map(), load = new Map();
  let double = 0;
  const end = Date.now() + 120000;
  while (owner.size < ORDERS && Date.now() < end) {
    await Promise.all(riders.map(async r => {
      const { offers = [] } = (await call(`/api/riders/${r.id}/offers`, null, r.token)).data;
      await Promise.all(offers.map(async o => {
        const res = await call(`/api/riders/${r.id}/offers/${o.offer_id}/accept`, {}, r.token);
        if (!res.ok) return;
        if (owner.has(o.order_id)) double++;
        owner.set(o.order_id, r.id);
        load.set(r.id, (load.get(r.id) || 0) + 1);
      }));
    }));
    console.log('Assigned:', owner.size, '/', ORDERS);
    await sleep(3000);
  }
  clearInterval(timer);
  console.log('Double assignment:', double);
  console.log('Max orders per rider:', Math.max(0, ...load.values()));
})();