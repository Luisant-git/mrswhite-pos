export const DEFAULT_TITLE = 'POS Suite 360';
export const DEFAULT_FAVICON = '/favicon.svg';
export const SHOP_TITLE = 'Mrs. White';
export const SHOP_FAVICON = '/mrswhite-favicon.svg';

export const isShopPathname = (pathname: string): boolean =>
  /^\/(shop|catalog)(\/|$)/i.test(pathname || '');

export const setPageBranding = (title: string, faviconHref: string) => {
  document.title = title;
  let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  const isSvg = faviconHref.toLowerCase().endsWith('.svg') || faviconHref.startsWith('data:image/svg');
  if (isSvg) {
    link.type = 'image/svg+xml';
  } else {
    link.removeAttribute('type');
  }
  link.href = faviconHref;
};
