import { hashPassword, comparePassword, signToken, verifyToken } from './auth';
import { calculateEndDate } from './datetime';
import { formatEmailBody } from '../app/api/orders/[id]/remind-manual/route';
import { encrypt, decrypt } from './crypto';
import { isSessionAllowed } from './session-policy';
import { csvCell } from './csv';
import { resolveSeedAdminPassword } from './seed-password';
import { normalizeCustomerName, normalizeCustomerPhone } from './customer';

function testIdentityNormalization() {
  console.log('Testing customer identity normalization...');

  const phoneCases: Array<[string, string]> = [
    ['0912 345 678', '0912345678'],
    ['+84 912 345 678', '0912345678'],
    ['0084-912-345-678', '0912345678'],
  ];

  for (const [input, expected] of phoneCases) {
    if (normalizeCustomerPhone(input) !== expected) {
      throw new Error(`FAILED: Phone normalization for ${input}`);
    }
  }

  if (normalizeCustomerName('  Nguyễn   Văn A  ') !== 'Nguyễn Văn A') {
    throw new Error('FAILED: Customer name normalization!');
  }

  console.log(' - Customer identity normalization PASSED');
}

function testCrypto() {
  console.log('Testing AES Cryptography...');
  const secretText = 'my_super_secret_smtp_password_123';
  
  const encrypted = encrypt(secretText);
  console.log(' - Encrypted:', encrypted);
  
  const decrypted = decrypt(encrypted);
  console.log(' - Decrypted:', decrypted);
  
  if (decrypted !== secretText) {
    throw new Error('FAILED: Crypto decryption does not match original secret text!');
  }
  console.log(' - Crypto testing PASSED');
}

function testAuth() {
  console.log('Testing Hashing & JWT Authentication...');
  
  // Test password hashing
  const rawPassword = 'mysecretpassword123';
  const hashed = hashPassword(rawPassword);
  
  console.log(' - Hashed Password:', hashed);
  const match = comparePassword(rawPassword, hashed);
  const failMatch = comparePassword('wrongpassword', hashed);
  
  console.log(' - Compare match:', match);
  console.log(' - Compare wrong password:', !failMatch);
  
  if (!match || failMatch) {
    throw new Error('FAILED: Hashing comparison failed!');
  }

  // Test JWT token
  const payload = {
    id: 'user-uuid-123456',
    name: 'Nguyễn Văn Test',
    email: 'test@example.com',
    role: 'admin',
  };

  const token = signToken(payload);
  console.log(' - Signed JWT:', token.substring(0, 30) + '...');
  
  const verified = verifyToken(token);
  console.log(' - Decoded JWT Role:', verified?.role);

  if (!verified || verified.id !== payload.id || verified.role !== payload.role) {
    throw new Error('FAILED: JWT verification does not match payload!');
  }
  
  console.log(' - Authentication testing PASSED');
}

function testPricingAndDates() {
  console.log('Testing Date Arithmetic for Expiry Dates...');
  
  const startDate = new Date('2026-06-19T12:00:00.000Z');
  
  // Test 1 day
  const end1Day = calculateEndDate(startDate, 1, 'day');
  console.log(' - 1 Day Expiry:', end1Day.toISOString());
  if (end1Day.getDate() !== 20) throw new Error('FAILED: Date calculation for 1 day!');

  // Test 3 months
  const end3Months = calculateEndDate(startDate, 3, 'month');
  console.log(' - 3 Months Expiry:', end3Months.toISOString());
  if (end3Months.getMonth() !== 8) throw new Error('FAILED: Date calculation for 3 months!'); // June (5) + 3 = September (8)

  // Test 1 year
  const end1Year = calculateEndDate(startDate, 1, 'year');
  console.log(' - 1 Year Expiry:', end1Year.toISOString());
  if (end1Year.getFullYear() !== 2027) throw new Error('FAILED: Date calculation for 1 year!');

  // Cuối tháng không được tràn sang tháng kế tiếp.
  const endOfFebruary = calculateEndDate(new Date('2026-01-31T12:00:00.000Z'), 1, 'month');
  if (endOfFebruary.getFullYear() !== 2026 || endOfFebruary.getMonth() !== 1 || endOfFebruary.getDate() !== 28) {
    throw new Error('FAILED: End-of-month calculation!');
  }

  // Ngày nhuận + 1 năm phải chốt ở 28/02.
  const leapYearEnd = calculateEndDate(new Date('2024-02-29T12:00:00.000Z'), 1, 'year');
  if (leapYearEnd.getFullYear() !== 2025 || leapYearEnd.getMonth() !== 1 || leapYearEnd.getDate() !== 28) {
    throw new Error('FAILED: Leap-year calculation!');
  }

  console.log(' - Date Arithmetic testing PASSED');
}

function testEmailTemplates() {
  console.log('Testing Email Template replacements...');
  
  const templateBody = 'Xin chào {{customer_name}}, dịch vụ {{product_name}} của bạn mã {{order_code}} hết hạn ngày {{end_date}}. Người bán: {{creator_name}} - {{company_name}}';
  
  const formatted = formatEmailBody(templateBody, {
    customerName: 'Nguyễn Khách',
    productName: 'Cloud Hosting VPS',
    orderCode: 'NM260619-9482',
    startDate: '19/06/2026',
    endDate: '19/09/2026',
    creatorName: 'Nguyễn Admin',
    companyName: 'Nhanh Media Co',
  });
  
  console.log(' - Formatted Email:', formatted);
  
  if (
    !formatted.includes('Nguyễn Khách') ||
    !formatted.includes('Cloud Hosting VPS') ||
    !formatted.includes('NM260619-9482') ||
    !formatted.includes('19/09/2026') ||
    !formatted.includes('Nguyễn Admin') ||
    !formatted.includes('Nhanh Media Co')
  ) {
    throw new Error('FAILED: Email template string replacements are incorrect!');
  }
  
  console.log(' - Email Template testing PASSED');
}


function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error('FAILED: ' + msg);
}

function testSessionRevocation() {
  console.log('Testing session revocation policy...');
  const now = Date.now();
  const iat = Math.floor(now / 1000) - 3600; // token phát hành 1 giờ trước
  const active = { role: 'admin', status: 'active', sessionsValidAfter: null };

  assert(isSessionAllowed(active, iat), 'active admin with no revocation must be allowed');
  assert(!isSessionAllowed(null, iat), 'deleted user must be rejected');
  assert(!isSessionAllowed({ ...active, status: 'locked' }, iat), 'locked user must be rejected');
  assert(!isSessionAllowed({ ...active, status: 'inactive' }, iat), 'inactive user must be rejected');
  assert(!isSessionAllowed({ ...active, role: 'member' }, iat), 'demoted user must be rejected');
  assert(
    !isSessionAllowed({ ...active, sessionsValidAfter: new Date(now) }, iat),
    'token issued before revocation must be rejected'
  );
  assert(
    isSessionAllowed({ ...active, sessionsValidAfter: new Date(now - 7200 * 1000) }, iat),
    'token issued after revocation must be allowed'
  );
  assert(
    !isSessionAllowed({ ...active, sessionsValidAfter: new Date(now) }, undefined),
    'token without iat must be rejected once revocation exists'
  );
  console.log(' - Session revocation testing PASSED');
}

function testCsvNeutralization() {
  console.log('Testing CSV formula neutralization...');
  for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\tcmd', '\rcmd', '=HYPERLINK("http://x","c")']) {
    assert(csvCell(bad).startsWith(`"'`), 'cell must be prefixed: ' + JSON.stringify(bad));
  }
  assert(csvCell('Mozilla/5.0') === '"Mozilla/5.0"', 'plain cell must be unchanged');
  assert(csvCell('2026-01-01T00:00:00.000Z') === '"2026-01-01T00:00:00.000Z"', 'ISO date must be unchanged');
  assert(csvCell('say "hi"') === '"say ""hi"""', 'quotes must be doubled');
  assert(csvCell(null) === '""', 'null becomes empty cell');
  console.log(' - CSV testing PASSED');
}

function testSeedPassword() {
  console.log('Testing seed admin password policy...');
  let threw = false;
  try { resolveSeedAdminPassword({ NODE_ENV: 'production' }); } catch { threw = true; }
  assert(threw, 'production without SEED_ADMIN_PASSWORD must throw');

  for (const weak of ['123456', 'short', 'admin123']) {
    threw = false;
    try { resolveSeedAdminPassword({ SEED_ADMIN_PASSWORD: weak }); } catch { threw = true; }
    assert(threw, 'weak password must be rejected: ' + weak);
  }

  const ok = resolveSeedAdminPassword({ SEED_ADMIN_PASSWORD: 'a-long-unique-pass-1' });
  assert(ok.password === 'a-long-unique-pass-1' && !ok.generated, 'provided strong password is used');

  const dev = resolveSeedAdminPassword({});
  assert(dev.generated && dev.password.length >= 12 && dev.password !== '123456', 'dev fallback is random, not 123456');
  console.log(' - Seed password testing PASSED');
}

function runAll() {
  console.log('==================================================');
  console.log('RUNNING AUTOMATED UNIT TESTS FOR NHANH MEDIA APP');
  console.log('==================================================');
  
  try {
    testCrypto();
    console.log('');
    testAuth();
    console.log('');
    testPricingAndDates();
    console.log('');
    testEmailTemplates();
    console.log('');
    testIdentityNormalization();
    console.log('');
    testSessionRevocation();
    console.log('');
    testCsvNeutralization();
    console.log('');
    testSeedPassword();
    console.log('');
    console.log('==================================================');
    console.log('SUCCESS: ALL AUTOMATED TESTS COMPLETED SUCCESSFULLY!');
    console.log('==================================================');
  } catch (error: unknown) {
    console.error('\nTESTING SUITE FAILURE DETECTED!');
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

runAll();
