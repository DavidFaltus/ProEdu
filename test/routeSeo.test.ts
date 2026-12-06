import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolvePageTitle, resolveRouteSeo } from '../src/services/analyticsService';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('Route SEO & page title resolution', () => {
  test('/testy resolves to Testy | ProEducator (never 404) and is indexable', () => {
    for (const url of ['/testy', '/testy/', '/testy?subject=ma']) {
      const seo = resolveRouteSeo(url);
      assert.equal(seo.title, 'Testy | ProEducator');
      assert.equal(resolvePageTitle(url), seo.title);
      assert.equal(seo.title.includes('404'), false);
      assert.equal(seo.canonicalPath, '/testy');
      assert.equal(seo.indexable, true);
      assert.ok(seo.description.length > 20);
    }
  });

  test('/testy/:testId resolves to Test | ProEducator (never 404) and is noindex', () => {
    for (const url of [
      '/testy/ma-2026-riadny-1',
      '/testy/ma-2026-riadny-1?mode=exam&fresh=1',
      '/testy/cj-2026-riadny-1/',
    ]) {
      const seo = resolveRouteSeo(url);
      assert.equal(seo.title, 'Test | ProEducator');
      assert.equal(seo.title.includes('404'), false);
      assert.equal(seo.indexable, false);
      assert.ok(seo.canonicalPath.startsWith('/testy/'));
      assert.equal(seo.canonicalPath.includes('?'), false);
    }
  });

  test('/testy/:testId/vysledek resolves to Výsledek testu | ProEducator (never 404) and is noindex', () => {
    for (const url of [
      '/testy/ma-2026-riadny-1/vysledek',
      '/testy/ma-2026-riadny-1/vysledek?attemptId=abc123',
      '/testy/cj-2026-riadny-1/vysledek/',
    ]) {
      const seo = resolveRouteSeo(url);
      assert.equal(seo.title, 'Výsledek testu | ProEducator');
      assert.equal(seo.title.includes('404'), false);
      assert.equal(seo.indexable, false);
      assert.ok(seo.canonicalPath.endsWith('/vysledek'));
    }
  });

  test('unknown subpath under /testy/:testId/:unknown still falls back to 404', () => {
    const seo = resolveRouteSeo('/testy/ma-2026-riadny-1/neexistuje');
    assert.equal(seo.title, 'Stránka nenalezena (404) | ProEducator');
    assert.equal(seo.indexable, false);
  });

  test('/statistics and /statistiky resolve to Statistiky | ProEducator (never 404)', () => {
    for (const url of ['/statistics', '/statistiky', '/statistics?tab=overview']) {
      const seo = resolveRouteSeo(url);
      assert.equal(seo.title, 'Statistiky | ProEducator');
      assert.equal(seo.title.includes('404'), false);
      assert.equal(seo.canonicalPath, '/statistics');
      assert.equal(seo.indexable, false);
    }
  });

  test('all core routes use the unified "<Název sekce> | ProEducator" format', () => {
    const expected: Array<[string, string]> = [
      ['/', 'Hlavní stránka | ProEducator'],
      ['/practice', 'Procvičování | ProEducator'],
      ['/testy', 'Testy | ProEducator'],
      ['/learning', 'Materiály | ProEducator'],
      ['/statistics', 'Statistiky | ProEducator'],
      ['/courses', 'Kurzy | ProEducator'],
      ['/teacher', 'Učitelský panel | ProEducator'],
      ['/settings', 'Nastavení | ProEducator'],
      ['/contact', 'Kontakt | ProEducator'],
      ['/login', 'Přihlášení | ProEducator'],
      ['/terms', 'Obchodní podmínky | ProEducator'],
      ['/privacy', 'Ochrana osobních údajů | ProEducator'],
      ['/doprava-a-platba', 'Doprava a platba | ProEducator'],
      ['/pravidla-opakovanych-plateb', 'Pravidla opakovaných plateb | ProEducator'],
    ];

    for (const [routePath, expectedTitle] of expected) {
      const seo = resolveRouteSeo(routePath);
      assert.equal(seo.title, expectedTitle, `Unexpected title for ${routePath}`);
      assert.ok(seo.title.endsWith(' | ProEducator'), `Title for ${routePath} must end with " | ProEducator"`);
    }
  });

  test('genuinely nonexistent routes still return 404 title with noindex', () => {
    const seo = resolveRouteSeo('/tahle-stranka-neexistuje');
    assert.equal(seo.title, 'Stránka nenalezena (404) | ProEducator');
    assert.equal(seo.indexable, false);
  });

  test('public/sitemap-pages.xml and public/robots.txt reflect /testy indexing rules', () => {
    const sitemapPages = fs.readFileSync(path.join(ROOT, 'public/sitemap-pages.xml'), 'utf8');
    assert.ok(
      sitemapPages.includes('<loc>https://www.proeducator.eu/testy</loc>'),
      'public/sitemap-pages.xml must include /testy'
    );

    const robotsTxt = fs.readFileSync(path.join(ROOT, 'public/robots.txt'), 'utf8');
    assert.ok(robotsTxt.includes('Allow: /testy'), 'public/robots.txt must allow /testy');
    assert.ok(robotsTxt.includes('Disallow: /testy/'), 'public/robots.txt must disallow /testy/ subpaths');
  });
});
