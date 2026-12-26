require('dotenv').config();
const URL = 'https://tomato-live-i4b3.onrender.com';

(async () => {
  const login = await fetch(URL + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
  });
  const { token } = await login.json();
  console.log('admin login', login.status);

  const res = await fetch(URL + '/api/admin/delays', { headers: { Authorization: 'Bearer ' + token } });
  console.log('delays', res.status, await res.json());
})();