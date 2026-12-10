import type { MetadataRoute } from 'next';

const appUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/dashboard/',
          '/pages/',
          '/connexion',
          '/hospitalisation/',
          '/licence/',
          '/portail/',
          '/servicemedecin/',
          '/statistiques/',
          '/test-logos/',
        ],
      },
    ],
    sitemap: `${appUrl}/sitemap.xml`,
  };
}
