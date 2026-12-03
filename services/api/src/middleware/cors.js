export function cors(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.get('origin');
    res.vary('Origin');
    if (!origin || !allowed.has(origin)) {
      if (req.method === 'OPTIONS') return res.sendStatus(403);
      return next();
    }

    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Tenant-Id',
      'Access-Control-Max-Age': '600',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
}
