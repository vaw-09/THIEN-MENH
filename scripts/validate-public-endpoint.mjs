#!/usr/bin/env node
import { isIP } from 'node:net';

const value = String(process.argv[2] || '').trim().toLowerCase();

function fail(message) {
  process.stderr.write(message + '\n');
  process.exit(1);
}

function publicIPv4(host) {
  if (isIP(host) !== 4) return false;
  const [a, b, c] = host.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // RFC 6598 shared/CGNAT.
  if (a === 169 && b === 254) return false; // Link-local.
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && c === 0) return false; // Special-purpose block.
  if (a === 192 && b === 0 && c === 2) return false; // TEST-NET-1.
  if (a === 192 && b === 88 && c === 99) return false; // Deprecated 6to4 relay.
  if (a === 198 && (b === 18 || b === 19)) return false; // Benchmarking.
  if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2.
  if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3.
  return true;
}

if (!value) fail('Thiếu public endpoint của VPS.');
if (isIP(value) === 4) {
  if (!publicIPv4(value)) {
    fail(value + ' là IPv4 private/CGNAT/reserved, không thể làm địa chỉ Internet public. Hãy nhập IPv4 public của VPS, không nhập IP LAN của điện thoại.');
  }
  process.stdout.write('PUBLIC_IPV4 ' + value + '\n');
  process.exit(0);
}
if (isIP(value) !== 0) fail('Chỉ hỗ trợ hostname DNS hoặc IPv4 public cho endpoint này.');
if (value.length > 253 || value.endsWith('.')) fail('Hostname không hợp lệ.');
const labels = value.split('.');
if (labels.length < 2 || labels.some(label =>
  label.length < 1 || label.length > 63 ||
  !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
)) fail('Nhập domain đầy đủ (FQDN), ví dụ game.example.net, không nhập https://.');
const suffix = labels.at(-1);
if (!/^[a-z]{2,63}$/.test(suffix) && !/^xn--[a-z0-9-]{2,59}$/.test(suffix)) {
  fail('Tên miền cần có TLD hợp lệ.');
}
if (['localhost', 'local', 'test', 'example', 'invalid', 'internal'].includes(suffix)) {
  fail('Tên miền nội bộ/đặt chỗ không dùng làm public endpoint.');
}
process.stdout.write('PUBLIC_HOSTNAME ' + value + '\n');
