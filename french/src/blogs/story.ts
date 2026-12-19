// Parse publisher markup in an inert template. Only freshly built elements
// with explicitly chosen attributes are ever attached to the live document.
const formatting = new Set([
  'p', 'div', 'br', 'hr', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code',
  'strong', 'em', 'b', 'i', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup', 'kbd',
  'ol', 'ul', 'li', 'dl', 'dt', 'dd', 'table', 'caption', 'thead', 'tbody', 'tfoot',
  'tr', 'th', 'td', 'figure', 'figcaption', 'details', 'summary',
]);

function webURL(value: string | null, base: string) {
  if (!value?.trim()) return;
  try {
    const url = new URL(value, base);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch { /* Ignore malformed links. */ }
}

function mediaURL(value: string | null, base: string) {
  const url = webURL(value, base);
  if (!url || url.protocol !== 'https:' || url.port || url.origin === location.origin) return;
  const host = url.hostname.replace(/\.$/, '');
  if (!host.includes('.') || host.startsWith('[') || /\.\d+$|\.(localhost|local|internal)$/.test(host)) return;
  if (/(^|\.)(doubleclick\.net|google-analytics\.com|pixel\.wp\.com|stats\.wp\.com)$/.test(host)) return;
  if (/(^|[./_-])(tracker|tracking|pixel|beacon|spacer|1x1)([./_-]|$)/i.test(host + url.pathname)) return;
  return url;
}

function externalLink(href: string, target = '_blank') {
  const a = document.createElement('a');
  a.href = href;
  a.target = target;
  a.rel = 'noopener noreferrer';
  return a;
}

function image(source: HTMLElement, base: string) {
  const url = mediaURL(source.getAttribute('data-src') || source.getAttribute('src'), base);
  if (!url) return;
  const size = ['width', 'height'].map(attr => source.getAttribute(attr) ?? '');
  const dimensions = [...size, source.style.width, source.style.height];
  if (dimensions.some(value => /^[01](?:px)?$/i.test(value.trim()))) return;
  const img = document.createElement('img');
  img.alt = source.getAttribute('alt') ?? '';
  img.referrerPolicy = 'no-referrer';
  img.loading = 'lazy';
  img.decoding = 'async';
  if (size.every(value => /^\d{1,5}$/.test(value))) {
    img.width = Number(size[0]);
    img.height = Number(size[1]);
  }
  img.onerror = () => {
    const fallback = img.closest('a') ? document.createElement('span') : externalLink(url.href);
    fallback.textContent = img.alt || 'Open image';
    img.replaceWith(fallback);
  };
  img.src = url.href;
  return img;
}

// Rebuild player URLs from IDs instead of accepting arbitrary paths,
// query parameters, permissions or srcdoc from the feed.
function player(url: URL) {
  const { hostname, pathname } = url;
  if (['youtube.com', 'www.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(hostname)) {
    const id = pathname.match(/^\/embed\/([\w-]{11})\/?$/)?.[1];
    if (id) return { name: 'YouTube', src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1' };
  }
  if (hostname === 'player.vimeo.com' && /^\/video\/\d+\/?$/.test(pathname)) {
    const hash = url.searchParams.get('h');
    const src = url.origin + pathname + '?autoplay=1&dnt=1';
    return { name: 'Vimeo', src: hash && /^[\da-f]+$/i.test(hash) ? src + '&h=' + hash : src };
  }
  if (hostname === 'videopress.com' && /^\/embed\/[\w-]+\/?$/.test(pathname)) {
    return { name: 'VideoPress', src: url.origin + pathname + '?autoPlay=1' };
  }
  if (hostname === 'open.spotify.com' && /^\/embed\/episode\/[\da-z]+(\/video)?$/i.test(pathname)) {
    return { name: 'Spotify', src: url.origin + pathname };
  }
}

function embed(source: Element, base: string) {
  const url = mediaURL(source.getAttribute('src') || source.getAttribute('data-src'), base);
  if (!url) return;
  const provider = player(url);
  if (!provider) return;
  const title = source.getAttribute('title') || provider.name + ' player';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Load ' + provider.name + ' player';
  button.onclick = () => {
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.sandbox.add('allow-scripts', 'allow-same-origin', 'allow-presentation');
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.referrerPolicy = 'strict-origin';
    frame.src = provider.src;
    button.replaceWith(frame);
    frame.focus();
  };
  return button;
}

function nativeVideo(source: Element, base: string) {
  const video = document.createElement('video');
  video.controls = true;
  video.playsInline = true;
  video.preload = 'none';
  for (const candidate of [source, ...source.querySelectorAll('source')]) {
    const url = mediaURL(candidate.getAttribute('src'), base);
    if (!url) continue;
    const track = document.createElement('source');
    track.src = url.href;
    video.append(track);
  }
  if (video.childElementCount) return video;
}

function copyChildren(source: ParentNode, parent: HTMLElement, base: string) {
  for (const node of source.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(node.textContent ?? '');
      continue;
    }
    if (!(node instanceof HTMLElement) || node.hidden) continue;
    const tag = node.localName === 'h1' ? 'h2' : node.localName;
    if (node.matches('script,style,noscript,form,object,embed,template,button,textarea,select,canvas')) continue;
    if (node.style.display === 'none' || node.style.visibility === 'hidden' || node.style.opacity === '0') continue;
    if (tag === 'img' || tag === 'iframe' || tag === 'video') {
      const media = tag === 'img' ? image(node, base) : tag === 'iframe' ? embed(node, base) : nativeVideo(node, base);
      if (media) parent.append(media);
      continue;
    }

    let clean: HTMLElement | undefined;
    if (tag === 'a') {
      const url = webURL(node.getAttribute('href'), base);
      if (url) {
        // Feed continuation links point back to the current story. Open those
        // in place so they work in mobile app contexts that block new tabs.
        const target = url.href === new URL(base).href ? '_self' : '_blank';
        clean = externalLink(url.href, target);
      }
    } else if (formatting.has(tag)) {
      clean = document.createElement(tag);
      if (tag === 'td' || tag === 'th') {
        for (const attr of ['rowspan', 'colspan']) {
          const span = node.getAttribute(attr);
          if (span && /^[1-9]\d?$/.test(span)) clean.setAttribute(attr, span);
        }
      }
      if (tag === 'ol' && /^-?\d{1,6}$/.test(node.getAttribute('start') ?? '')) {
        clean.setAttribute('start', node.getAttribute('start')!);
      }
    }
    if (clean) parent.append(clean);
    copyChildren(node, clean ?? parent, base);
  }
}

export function renderStory(container: HTMLElement, { body, link }: { body: string; link: string }) {
  const template = document.createElement('template');
  template.innerHTML = body;
  container.classList.toggle('plain', !template.content.firstElementChild);
  copyChildren(template.content, container, link);
  if (!container.textContent?.trim() && !container.querySelector('img,video,button')) {
    container.textContent = 'Open the original to read this article.';
  }
}
