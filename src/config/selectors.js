/**
 * HTML element selectors and their URL attributes to process
 * @type {Array<{selector: string, attr: string, isAnchor: boolean}>}
 */
export const urlSelectors = [
  { selector: 'a[href]', attr: 'href', isAnchor: true },
  { selector: 'link[href]', attr: 'href', isAnchor: false },
  { selector: 'area[href]', attr: 'href', isAnchor: false },
  { selector: 'script[src]', attr: 'src', isAnchor: false },
  { selector: 'img[src]', attr: 'src', isAnchor: false },
  { selector: 'iframe[src]', attr: 'src', isAnchor: false },
  { selector: 'source[src]', attr: 'src', isAnchor: false },
  { selector: 'embed[src]', attr: 'src', isAnchor: false },
  { selector: 'track[src]', attr: 'src', isAnchor: false },
  { selector: 'form[action]', attr: 'action', isAnchor: false },
  { selector: 'object[data]', attr: 'data', isAnchor: false },
  { selector: 'video[poster]', attr: 'poster', isAnchor: false },
  { selector: 'meta[content]', attr: 'content', isAnchor: false }
];

/**
 * Elements whose URL is read by crawlers and has to stay absolute: Open Graph
 * and Twitter card tags and the canonical link. An absolute URL in one of
 * them is left as written, even on a local hostname.
 * @type {string}
 */
export const absoluteUrlSelector = [
  'meta[property^="og:" i]',
  'meta[name^="og:" i]',
  'meta[property^="twitter:" i]',
  'meta[name^="twitter:" i]',
  'link[rel~="canonical" i]'
].join(', ');

/**
 * Elements whose attribute holds a list of image candidates (URL plus
 * descriptor) and not a single URL
 * @type {Array<{selector: string, attr: string}>}
 */
export const srcsetSelectors = [
  { selector: 'img[srcset]', attr: 'srcset' },
  { selector: 'source[srcset]', attr: 'srcset' },
  { selector: 'link[imagesrcset]', attr: 'imagesrcset' }
];
