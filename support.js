const router = require('express').Router();
const db = require('./db');
const requireRole = require('./middleware');

db.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now()')
  .catch(e => console.log(e.message));

// delay cha karan code tharavto, AI nahi
function delayReason(o) {
  if (['DELIVERED', 'CANCELLED'].includes(o.status)) return 'NONE';
  if (!o.paid) return 'PAYMENT_PENDING';
  if (o.status === 'PLACED') return 'RESTAURANT_NOT_ACCEPTED';
  if (o.status === 'ACCEPTED') return 'FOOD_PREPARING';
  if (o.status === 'READY') return o.rider_id ? 'RIDER_GOING_TO_RESTAURANT' : 'NO_RIDER_YET';
  return 'ON_THE_WAY';
}

// tool: fakt swatachi order vachta yete
async function getOrderStatus(customerId, orderId) {
  const r = await db.query(
    `SELECT *, round(extract(epoch FROM now() - created_at) / 60) AS age FROM orders
     WHERE customer_id=$1 AND ($2::int IS NULL OR id=$2) ORDER BY id DESC LIMIT 1`,
    [customerId, orderId]);
  const o = r.rows[0];
  if (!o) return { found: false };
  return { found: true, order_id: o.id, status: o.status, paid: o.paid,
    minutes_since_order_placed: Number(o.age), delay_reason: delayReason(o) };
}

const tools = [{ type: 'function', function: {
  name: 'get_order_status',
  description: 'Get real status and delay reason of the customer order',
  parameters: { type: 'object', properties: {} }
} }];

async function askAI(messages, toolChoice) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.GROQ_API_KEY },
    body: JSON.stringify({ model: 'openai/gpt-oss-20b', messages, tools, tool_choice: toolChoice }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error('AI error ' + res.status);
  return (await res.json()).choices[0].message;
}

router.post('/ask', requireRole('customer'), async (req, res) => {
  const { question, order_id } = req.body || {};
  if (typeof question !== 'string' || !question.trim() || question.length > 500)
    return res.status(400).json({ error: { message: 'question required (max 500)' } });

  const id = Number.isInteger(order_id) && order_id > 0 && order_id < 1e9 ? order_id : null;
  const data = await getOrderStatus(req.user.id, id);
  if (!data.found) return res.json({ answer: 'I could not find that order.', ...data });

  let answer;
  try {
    const messages = [
      { role: 'system', content: 'You are Tomato support. Answer in 2 short sentences using only the tool result. Never invent status, time or rider details. Never say the order was on time or late. minutes_since_order_placed is time since the order was placed, not since delivery.' },
      { role: 'user', content: question }
    ];
    const first = await askAI(messages, 'required');   // AI tool magto
    messages.push(first);
    for (const call of first.tool_calls)
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(data) });
    answer = (await askAI(messages, 'none')).content;
  } catch (e) {
    console.log(e.message);
  }
  // AI band padla tari khari mahiti milte
  answer = answer || `Order ${data.order_id} is ${data.status}. Reason: ${data.delay_reason}.`;
  res.json({ answer, ...data });
});

module.exports = router;