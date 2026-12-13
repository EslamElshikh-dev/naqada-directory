export function isActivityMapUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    return url.hostname === 'maps.app.goo.gl'
      || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps'))
      || (['google.com', 'www.google.com', 'maps.google.com'].includes(url.hostname)
        && (url.pathname.startsWith('/maps') || (url.hostname === 'maps.google.com' && url.pathname === '/')));
  } catch { return false; }
}

export function hasListingMap(value?: string | null) {
  if (!value || !isActivityMapUrl(value)) return false;
  const url = new URL(value);
  const { hostname, pathname, searchParams } = url;
  if (hostname === 'maps.app.goo.gl') return pathname.length > 1;
  if (hostname === 'goo.gl') return /^\/maps\/[^/]+/.test(pathname);
  if (searchParams.get('query_place_id') || searchParams.get('destination_place_id')
    || searchParams.get('cid') || searchParams.get('ftid')) return true;
  if (/^\/maps\/(?:place|dir)\/[^/]+/i.test(pathname)) return true;
  const position = searchParams.get('query') || searchParams.get('q') || searchParams.get('destination') || '';
  if (/^place_id:\S+$/i.test(position)) return true;
  const coordinates = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(position.trim());
  return Boolean(coordinates && Math.abs(Number(coordinates[1])) <= 90 && Math.abs(Number(coordinates[2])) <= 180);
}

export function activityMapLink(listing: { name: string; address: string; locality: string; maps_url?: string | null }) {
  if (listing.maps_url && hasListingMap(listing.maps_url)) {
    return { url: listing.maps_url, label: 'الاتجاهات', hasPin: true };
  }
  const query = `${listing.name}، ${listing.address}، ${listing.locality}، نقادة، قنا`;
  return { url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, label: 'بحث بالعنوان', hasPin: false };
}
