const api = process.env.API_URL || 'http://localhost:5100';

/** The browser only talks to this origin; API calls are proxied to Express. */
export default {
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${api}/api/v1/:path*` }];
  },
};
