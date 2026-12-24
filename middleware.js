const jwt = require('jsonwebtoken');

// requireRole('rider') mhanje fakt rider la pravesh
module.exports = (...roles) => (req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  let user;
  try {
    user = jwt.verify(token, process.env.JWT_SECRET);  // token khara aahe ka
  } catch {
    return res.status(401).json({ error: { message: 'Login required' } });
  }
  if (roles.length && !roles.includes(user.role))
    return res.status(403).json({ error: { message: 'Not allowed' } });
  req.user = user;
  next();
};