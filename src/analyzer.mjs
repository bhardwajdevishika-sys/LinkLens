// LinkLens: deterministic, local-only URL inspection. No network requests.
export const MAX_URL_LENGTH = 4096;
export const ANALYSIS_VERSION = '1.0.0';
export const RISK_LEVELS = Object.freeze([
  { max: 19, id: 'low', label: 'Few indicators', advice: 'Check the destination independently. A low score does not prove a link is safe.' },
  { max: 39, id: 'review', label: 'Review recommended', advice: 'Pause before opening the link. Verify the sender and destination through a trusted channel.' },
  { max: 64, id: 'elevated', label: 'Elevated indicators', advice: 'Do not enter credentials or payment details. Verify the destination using an independently known address.' },
  { max: 100, id: 'high', label: 'High indicators', advice: 'Avoid opening the link. If it came from a workplace message, report it through your approved security process.' }
]);

const failure = (code, error) => ({ ok: false, code, error });
const isIPv4 = host => /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
const isIPv6 = host => host.startsWith('[') && host.endsWith(']');
const safeDecode = text => { try { return decodeURIComponent(text); } catch { return text; } };

export function analyzeUrl(input) {
  if (typeof input !== 'string') return failure('TYPE', 'Enter a URL as text.');
  const raw = input.trim();
  if (!raw) return failure('EMPTY', 'Paste or enter a URL to analyze.');
  if (raw.length > MAX_URL_LENGTH) return failure('LENGTH', 'This URL is too long. The limit is 4,096 characters.');
  if (/[\u0000-\u0020\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(raw)) {
    return failure('WHITESPACE', 'URLs cannot contain spaces, control characters, or invisible formatting characters.');
  }

  const explicit = raw.match(/^([a-z][a-z\d+.-]*):\/\//i);
  const hostWithPort = /^(?:localhost|[\w.-]+\.[\w.-]+):\d{1,5}(?:[/?#]|$)/i.test(raw);
  const otherScheme = /^[a-z][a-z\d+.-]*:/i.test(raw) && !explicit && !hostWithPort;
  if (otherScheme || (explicit && !/^https?$/i.test(explicit[1]))) {
    return failure('SCHEME', 'Only HTTP and HTTPS web URLs are supported.');
  }
  if (raw.startsWith('//')) return failure('SCHEME', 'Enter a full URL or a hostname without leading slashes.');
  const assumedScheme = !explicit;
  const candidate = assumedScheme ? 'https://' + raw : raw;
  let url;
  try { url = new URL(candidate); } catch { return failure('INVALID', 'That does not look like a valid web URL. Check the hostname and port.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return failure('INVALID', 'Enter a valid HTTP or HTTPS destination.');
  const host = url.hostname.toLowerCase();
  const plainHost = host.replace(/\.$/, '');
  const numeric = isIPv4(plainHost) || isIPv6(plainHost);
  const local = !numeric && (plainHost === 'localhost' || !plainHost.includes('.') || plainHost.endsWith('.local'));
  if (assumedScheme && local && plainHost !== 'localhost' && !plainHost.endsWith('.local')) {
    return failure('HOSTNAME', 'Enter a full hostname, such as example.test, or include http:// or https:// for an internal hostname.');
  }

  const authority = candidate.replace(/^https?:\/\//i, '').split(/[/?#\\]/)[0];
  const rawHost = authority.slice(authority.lastIndexOf('@') + 1);
  const unicodeHost = /[^\x00-\x7f]/u.test(rawHost) || plainHost.split('.').some(label => label.startsWith('xn--'));
  const labels = numeric ? [] : plainHost.split('.').filter(Boolean);
  const hyphens = (plainHost.match(/-/g) || []).length;
  const queryCount = Array.from(url.searchParams.keys()).length;
  const encodedCount = (raw.match(/%[\da-f]{2}/gi) || []).length;
  const actionWords = /(?:^|[./_\-])(?:login|logon|verify|verification|password|reset|signin|account|secure|update|confirm|claim)(?=$|[./_\-])/i;
  const actionTerm = actionWords.test(plainHost) || actionWords.test(safeDecode(url.pathname));
  const checks = [];
  const add = (id, title, triggered, points, explanation, detail) => checks.push({
    id, title, triggered: Boolean(triggered), weight: points,
    points: triggered ? points : 0, explanation, detail: triggered ? detail : 'Not detected'
  });

  add('http', 'Unencrypted HTTP', url.protocol === 'http:', 12,
    'HTTP does not encrypt traffic. HTTPS is preferable, but even HTTPS sites can be malicious.', 'The URL uses HTTP.');
  add('ip', 'Direct IP address', numeric, 22,
    'A numeric destination can make it harder to recognize the organization behind a link. Legitimate internal systems also use IP addresses.', 'The destination is an IP address, not a named domain.');
  add('userinfo', 'Embedded user information', Boolean(url.username || url.password || authority.includes('@')), 30,
    'User-information syntax can make the real destination less obvious. Credentials are never included in this report.', 'User-information syntax is present; its contents are hidden.');
  add('idn', 'Internationalized hostname', unicodeHost, 16,
    'Unicode and punycode are useful for multilingual domains, but similar-looking characters can require extra scrutiny.', 'Unicode or punycode encoding is present in the hostname.');
  add('port', 'Non-default port', Boolean(url.port), 10,
    'Uncommon ports are legitimate in many systems but may deserve additional verification.', 'Port ' + (url.port || '') + ' is explicitly non-default.');
  add('depth', 'Many hostname labels', labels.length >= 5, 8,
    'A long chain of labels can make the actual destination harder to read. This is not a registrable-domain check.', labels.length + ' dot-separated hostname labels.');
  add('host_length', 'Long hostname', plainHost.length > 50, 8,
    'Unusually long hostnames can make destination review more difficult.', plainHost.length + ' characters in the hostname.');
  add('hyphens', 'Many hyphens in hostname', !numeric && hyphens >= 3, 7,
    'Hyphens are common in legitimate domains; several in one host are a weak indicator worth checking.', hyphens + ' hyphens in the hostname.');
  add('action_words', 'Account or verification wording', actionTerm, 6,
    'Account, login and verification words are common in both legitimate and deceptive links. Treat this only as a weak signal.', 'Account-related wording was detected in the hostname or path.');
  add('encoding', 'Multiple encoded characters', encodedCount >= 4, 7,
    'Encoded characters can reduce readability, although encoding is also normal for legitimate URLs.', encodedCount + ' percent-encoded sequences.');
  add('query', 'Many query parameters', queryCount >= 6, 5,
    'Long sets of parameters can obscure a URL. Parameter values are not recorded.', queryCount + ' query parameters; values hidden.');
  add('slash', 'Ambiguous slash syntax', raw.includes('\\'), 12,
    'Browsers may normalize backslashes when parsing web URLs. Inspect the actual parsed destination carefully.', 'A backslash occurs in the supplied URL.');
  add('local', 'Internal or single-label host', local, 8,
    'Internal hostnames are not independently identifiable as public domains. Confirm they belong to your own environment.', 'A local or single-label hostname was parsed.');

  const score = Math.min(100, checks.reduce((sum, check) => sum + check.points, 0));
  const risk = RISK_LEVELS.find(level => score <= level.max);
  return {
    ok: true, version: ANALYSIS_VERSION, score,
    risk: risk.id, label: risk.label, advice: risk.advice, assumedScheme,
    hostname: host, protocol: url.protocol.slice(0, -1).toUpperCase(),
    port: url.port ? Number(url.port) : (url.protocol === 'https:' ? 443 : 80),
    addressType: numeric ? (isIPv6(plainHost) ? 'IPv6 address' : 'IPv4 address') : local ? 'Internal hostname' : 'Named hostname',
    pathLength: url.pathname.length, queryCount, hasFragment: Boolean(url.hash),
    flags: checks.filter(check => check.triggered).length, checks
  };
}

export function createReport(result, timestamp = new Date().toISOString()) {
  if (!result?.ok) throw new Error('A completed analysis is required.');
  // The result deliberately does not include original input, paths, credentials or query values.
  return {
    product: 'LinkLens', version: ANALYSIS_VERSION, scannedAt: timestamp,
    scope: 'Offline URL-structure heuristics (not a verdict, reputation check, or website scan)',
    result: { ...result, checks: result.checks.map(check => ({ ...check })) }
  };
}

export function reportText(result) {
  if (!result?.ok) throw new Error('A completed analysis is required.');
  return [
    'LinkLens — URL structure report', 'Destination: ' + result.hostname,
    'Protocol: ' + result.protocol, 'Risk indicators: ' + result.score + '/100 (' + result.label + ')',
    'Signals: ' + result.flags + '/' + result.checks.length,
    ...result.checks.filter(check => check.triggered).map(check => '- ' + check.title + ' (+' + check.points + '): ' + check.detail),
    '', 'Recommendation: ' + result.advice,
    'Note: this is a local heuristic assessment, not proof of safety or maliciousness.'
  ].join('\n');
}
