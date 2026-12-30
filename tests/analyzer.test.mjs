import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeUrl, createReport, reportText } from '../src/analyzer.mjs';

const check = (result, id) => result.checks.find(c => c.id === id);
test('simple HTTPS has few indicators, not a verdict', () => {
  const r = analyzeUrl('https://example.test');
  assert.equal(r.ok, true); assert.equal(r.score, 0);
  assert.equal(r.risk, 'low'); assert.equal(r.checks.length, 13);
  assert.match(r.advice, /does not prove/);
});
test('bare hostname defaults to HTTPS', () => {
  const r = analyzeUrl('example.test:8443/path');
  assert.equal(r.assumedScheme, true);
  assert.equal(r.protocol, 'HTTPS'); assert.equal(r.port, 8443);
  assert.equal(check(r, 'port').triggered, true);
});
test('HTTP and default port are recognized', () => {
  const r = analyzeUrl('http://example.test:80');
  assert.equal(r.port, 80); assert.equal(r.score, 12);
  assert.equal(check(r, 'port').triggered, false);
});
test('synthetic review and elevated examples score correctly', () => {
  assert.equal(analyzeUrl('http://account-check-login.example.test:8080/verify').risk, 'review');
  const r = analyzeUrl('http://192.0.2.10:8080/verify');
  assert.equal(r.score, 50); assert.equal(r.risk, 'elevated'); assert.equal(r.flags, 4);
});
test('IPv6 and normalized numeric hosts', () => {
  assert.equal(analyzeUrl('https://[2001:db8::1]').addressType, 'IPv6 address');
  assert.equal(check(analyzeUrl('https://0xc0000201'), 'ip').triggered, true);
});
test('embedded credentials use actual parsed host and private content is omitted', () => {
  const r = analyzeUrl('https://PRIVATE_USER:PRIVATE_PASSWORD@example.test/PRIVATE_PATH?token=PRIVATE_TOKEN#PRIVATE_FRAGMENT');
  assert.equal(r.hostname, 'example.test'); assert.equal(check(r, 'userinfo').triggered, true);
  assert.doesNotMatch(JSON.stringify(createReport(r)), /PRIVATE_/);
  assert.doesNotMatch(reportText(r), /PRIVATE_/);
});
test('internationalized host is recognized', () => {
  const r = analyzeUrl('https://exämple.test');
  assert.match(r.hostname, /^xn--/); assert.equal(check(r, 'idn').triggered, true);
});
test('path keywords and repeated encoding trigger independently', () => {
  const r = analyzeUrl('https://example.test/verify/%41%42%43%44');
  assert.equal(check(r, 'action_words').triggered, true);
  assert.equal(check(r, 'encoding').triggered, true);
});
test('query count includes duplicate keys and preserves no values', () => {
  const r = analyzeUrl('https://example.test/?a=SECRET&a=2&b=3&c=4&d=5&e=6');
  assert.equal(r.queryCount, 6); assert.equal(check(r, 'query').triggered, true);
  assert.doesNotMatch(JSON.stringify(r), /SECRET/);
});
test('internal hostname produces local indicator', () => {
  const r = analyzeUrl('http://localhost');
  assert.equal(check(r, 'local').triggered, true);
  assert.equal(r.addressType, 'Internal hostname');
});
test('backslash normalization is reported', () => {
  const r = analyzeUrl('https://example.test\\@other.test/');
  assert.equal(r.hostname, 'example.test'); assert.equal(check(r, 'slash').triggered, true);
});
test('deep, long, hyphenated host detection', () => {
  const r = analyzeUrl('https://a.b.c.d.extra-long-example-hostname-with-lots-of-characters.test');
  for (const id of ['depth', 'host_length', 'hyphens']) assert.equal(check(r, id).triggered, true);
});
test('invalid or unsupported inputs fail gracefully', () => {
  for (const input of ['', '  ', null, 42, 'file:///etc/passwd', 'javascript:alert(1)', 'ftp://example.test', '//example.test', 'not a url', 'words', 'https://example.test:99999', 'https://example.test\u200b', 'https://', 'https://example.test/' + 'a'.repeat(4097)]) {
    assert.equal(analyzeUrl(input).ok, false, String(input).slice(0, 60));
  }
});
test('score always equals capped sum and high label is consistent', () => {
  const r = analyzeUrl('http://u:p@a.b.c.d.account-very-long-example-host-name-with-many-hyphens.test:8080/verify/%41%42%43%44?a=1&b=2&c=3&d=4&e=5&f=6');
  assert.equal(r.score, Math.min(100, r.checks.reduce((s, c) => s + c.points, 0)));
  assert.ok(r.score >= 65); assert.equal(r.risk, 'high');
  assert.ok(r.score <= 100);
});
test('report format has timestamp, version, limitations and no raw URL', () => {
  const r = createReport(analyzeUrl('https://example.test/hidden-path'), '2026-01-01T00:00:00.000Z');
  assert.equal(r.scannedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(r.product, 'LinkLens'); assert.match(r.scope, /not a verdict/);
  assert.doesNotMatch(JSON.stringify(r), /hidden-path/);
});
test('invalid results are not exportable', () => {
  assert.throws(() => createReport(analyzeUrl(''))); assert.throws(() => reportText(null));
});
