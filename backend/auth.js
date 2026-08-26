function requireAuth(request, response, next) {
  if (!request.session || !request.session.userId) return response.status(401).json({ error: 'Unauthorized' });
  next();
}

function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.session || !request.session.userId) return response.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(request.session.role)) return response.status(403).json({ error: 'Forbidden' });
    next();
  };
}

function optionalAuth(request, _response, next) {
  // Attach user data if logged in, continue if not.
  next();
}

module.exports = { requireAuth, requireRole, optionalAuth };
