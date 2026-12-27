import type { MetadataRoute } from 'next';

/**
 * Search engines are welcome on the home page and on salons' booking pages.
 * This keeps them out of nothing: sign-in and each route's own check do that.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/auth/',
        '/booking/',
        '/dashboard',
        '/design-system',
        '/onboarding',
      ],
    },
  };
}
