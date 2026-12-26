module.exports = function handler(_req, res) {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json({
    key: process.env.POSTHOG_KEY || null,
    host: process.env.POSTHOG_HOST || 'https://us.i.posthog.com',
    flagKey: 'homepage-v86-experiment',
  });
};
