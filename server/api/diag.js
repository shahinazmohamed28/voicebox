/**
 * Dependency-free diagnostic endpoint: GET /api/diag
 *
 * Answers even when the main app cannot load, so a broken deployment can be
 * told apart from a broken build from the outside. It never prints a secret's
 * value, only whether the variable is present.
 */
module.exports = (req, res) => {
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(
    JSON.stringify({
      ok: true,
      where: 'diag',
      node: process.version,
      onVercel: Boolean(process.env.VERCEL),
      nodeEnv: process.env.NODE_ENV || null,
      env: {
        DATABASE_URL: Boolean(process.env.DATABASE_URL),
        JWT_ACCESS_SECRET: Boolean(process.env.JWT_ACCESS_SECRET),
        JWT_REFRESH_SECRET: Boolean(process.env.JWT_REFRESH_SECRET),
        CLIENT_URL: Boolean(process.env.CLIENT_URL),
        CRON_SECRET: Boolean(process.env.CRON_SECRET),
      },
      time: new Date().toISOString(),
    })
  );
};
