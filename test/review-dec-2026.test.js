import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Metalsmith from 'metalsmith';
import safeLinks from '../src/index.js';
import { rewriteSrcset, splitAbsoluteUrl } from '../src/utils/url.js';

/**
 * Run the plugin on one in-memory HTML file with a real Metalsmith instance
 * @param {string} html - The file's contents
 * @param {Object} options - Plugin options
 * @returns {Promise<string>} The processed contents
 */
const process = (html, options) =>
  new Promise((resolve, reject) => {
    const files = { 'page.html': { contents: Buffer.from(html) } };
    safeLinks(options)(files, Metalsmith(import.meta.dirname), (error) =>
      error ? reject(error) : resolve(files['page.html'].contents.toString())
    );
  });

const local = { hostnames: ['example.com'] };

describe('December 2026 review', () => {
  it('emits no deprecation warning for URL parsing', async (t) => {
    const warnings = [];
    const onWarning = (warning) => warnings.push(warning.code);
    globalThis.process.on('warning', onWarning);
    t.after(() => globalThis.process.off('warning', onWarning));

    await process('<a href="https://example.com/a">a</a>', local);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(warnings.includes('DEP0169'), false);
  });

  it('keeps existing rel tokens on external links', async () => {
    const result = await process('<a href="https://other.com/" rel="nofollow sponsored">x</a>', local);

    assert.ok(result.includes('rel="nofollow sponsored noopener noreferrer"'));
    assert.ok(result.includes('target="_blank"'));
  });

  it('does not duplicate rel tokens that are already present', async () => {
    const result = await process('<a href="https://other.com/" rel="noopener">x</a>', local);

    assert.ok(result.includes('rel="noopener noreferrer"'));
  });

  it('keeps path, query and hash of a local URL exactly as written', async () => {
    const result = await process('<a href="https://EXAMPLE.com:8080/a b/c?x=1&amp;y=ü#top">x</a>', local);

    assert.ok(result.includes('href="/a b/c?x=1&amp;y=ü#top"'));
  });

  it('turns a local URL without a path into the root', async () => {
    assert.ok((await process('<a href="https://example.com">x</a>', local)).includes('href="/"'));
    assert.ok((await process('<a href="https://example.com?x=1">x</a>', local)).includes('href="/?x=1"'));
  });

  it('accepts a basePath with slashes at either end', async () => {
    for (const basePath of ['app', '/app', 'app/', '/app/']) {
      const result = await process('<a href="/about/">x</a><img src="https://example.com/i.png">', {
        ...local,
        basePath
      });
      assert.ok(result.includes('href="/app/about/"'), basePath);
      assert.ok(result.includes('src="/app/i.png"'), basePath);
    }
  });

  it('applies basePath when no hostnames are given', async () => {
    const result = await process('<a href="/about/">x</a>', { basePath: 'app' });

    assert.ok(result.includes('href="/app/about/"'));
  });

  it('rewrites every candidate of a srcset and keeps the descriptors', async () => {
    const result = await process(
      '<picture><source srcset="/img/a-320.webp 320w, https://example.com/img/a-640.webp 640w"><img src="/img/a.jpg" srcset="/img/a.jpg 1x,/img/a@2x.jpg 2x, https://cdn.other.com/a,b.jpg 3x"></picture>',
      { ...local, basePath: 'app' }
    );

    assert.ok(result.includes('<source srcset="/app/img/a-320.webp 320w, /app/img/a-640.webp 640w">'));
    assert.ok(result.includes('srcset="/app/img/a.jpg 1x, /app/img/a@2x.jpg 2x, https://cdn.other.com/a,b.jpg 3x"'));
  });

  it('leaves a srcset without local URLs untouched', () => {
    const srcset = 'a.jpg 1x,  b.jpg 2x';
    assert.equal(
      rewriteSrcset(srcset, (url) => url),
      srcset
    );
  });

  it('does not re-serialize a file in which nothing was rewritten', async () => {
    const html = '<p>No links here</p>';
    assert.equal(await process(html, local), html);
  });

  it('leaves protocol-relative, relative and special URLs alone', async () => {
    const html =
      '<html><head></head><body><a href="//example.com/a">a</a><a href="b/c.html">b</a><img src="data:image/png;base64,AAAA"><a href="https://example.com/x">x</a></body></html>';
    const result = await process(html, local);

    assert.ok(result.includes('href="//example.com/a"'));
    assert.ok(result.includes('href="b/c.html"'));
    assert.ok(result.includes('src="data:image/png;base64,AAAA"'));
    assert.ok(result.includes('href="/x"'));
  });

  it('keeps absolute URLs in Open Graph, Twitter and canonical tags', async () => {
    const head = [
      '<meta property="og:url" content="https://example.com/page/">',
      '<meta property="og:image" content="https://example.com/img/social.jpg">',
      '<meta name="twitter:image" content="https://example.com/img/card.jpg">',
      '<link rel="canonical" href="https://example.com/page/">'
    ];
    const html = `<html><head>${head.join('')}<meta name="thumbnail" content="https://example.com/img/thumb.jpg"><link rel="stylesheet" href="https://example.com/site.css"></head><body><a href="https://example.com/page/">x</a></body></html>`;

    for (const options of [local, { ...local, basePath: 'app' }]) {
      const result = await process(html, options);
      const prefix = options.basePath ? '/app' : '';
      for (const tag of head) {
        assert.ok(result.includes(tag), `${tag} with ${JSON.stringify(options)}`);
      }
      // everything else is still rewritten
      assert.ok(result.includes(`<meta name="thumbnail" content="${prefix}/img/thumb.jpg">`));
      assert.ok(result.includes(`<link rel="stylesheet" href="${prefix}/site.css">`));
      assert.ok(result.includes(`<a href="${prefix}/page/">`));
    }
  });

  it('still puts the base path in front of a root-relative Open Graph or canonical URL', async () => {
    const result = await process(
      '<html><head><meta property="og:image" content="/img/social.jpg"><link rel="canonical" href="/page/"></head><body></body></html>',
      { ...local, basePath: 'app' }
    );

    assert.ok(result.includes('content="/app/img/social.jpg"'));
    assert.ok(result.includes('href="/app/page/"'));
  });

  it('returns null for strings that are not absolute URLs', () => {
    for (const value of ['mailto:a@example.com', '/path', 'path', 'http://', '']) {
      assert.equal(splitAbsoluteUrl(value), null, value);
    }
  });
});
