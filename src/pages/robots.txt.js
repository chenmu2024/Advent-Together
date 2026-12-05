import {isRelease} from '../lib/seo.mjs';
export function GET({site}){const enabled=isRelease(site,import.meta.env.PUBLIC_RELEASE_INDEX);return new Response('User-agent: *\nAllow: /\nDisallow: /api/\n'+(enabled?'Sitemap: '+new URL('/sitemap.xml',site).href+'\n':''),{headers:{'Content-Type':'text/plain'}})}
