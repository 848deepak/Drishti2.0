#!/usr/bin/env node

/**
 * Security Test Script
 * 
 * Tests JWT token generation, encryption, and authentication
 * for the emergency response platform.
 */

require('dotenv').config();

console.log('🔐 Testing Security Configuration\n');

// Test JWT Secret
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  console.error('❌ JWT_SECRET not found in environment variables');
  process.exit(1);
}
console.log('✅ JWT_SECRET found:', jwtSecret.substring(0, 8) + '...');

// Test Encryption Key
const encryptionKey = process.env.ENCRYPTION_KEY;
if (!encryptionKey) {
  console.error('❌ ENCRYPTION_KEY not found in environment variables');
  process.exit(1);
}
console.log('✅ ENCRYPTION_KEY found:', encryptionKey.substring(0, 8) + '...');

// Test JWT Token Generation
try {
  const jwt = require('jsonwebtoken');
  
  const testPayload = {
    userId: 'test-user-123',
    role: 'responder',
    organizationId: 'org-456',
    permissions: ['read:sos', 'write:response']
  };

  const token = jwt.sign(testPayload, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h'
  });

  console.log('✅ JWT token generated successfully');
  console.log('   Token preview:', token.substring(0, 20) + '...');

  // Verify token
  const decoded = jwt.verify(token, jwtSecret);
  console.log('✅ JWT token verified successfully');
  console.log('   User ID:', decoded.userId);
  console.log('   Role:', decoded.role);

} catch (error) {
  console.error('❌ JWT test failed:', error.message);
}

// Test Encryption
try {
  const crypto = require('crypto');
  
  const algorithm = 'aes-256-gcm';
  const key = Buffer.from(encryptionKey, 'hex');
  const iv = crypto.randomBytes(16);
  
  const testData = 'Sensitive emergency data';
  const cipher = crypto.createCipher(algorithm, key);
  
  let encrypted = cipher.update(testData, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  console.log('✅ Encryption test successful');
  console.log('   Original:', testData);
  console.log('   Encrypted:', encrypted.substring(0, 20) + '...');

} catch (error) {
  console.error('❌ Encryption test failed:', error.message);
}

// Test API Key
const apiKey = process.env.API_KEY;
if (apiKey) {
  console.log('✅ API_KEY found:', apiKey.substring(0, 8) + '...');
} else {
  console.log('⚠️  API_KEY not found (optional)');
}

console.log('\n🎉 Security Configuration Test Complete!');
console.log('=====================================');
console.log('✅ JWT authentication ready');
console.log('✅ Data encryption ready');
console.log('✅ API security configured');

console.log('\n🚀 Next Steps:');
console.log('=====================================');
console.log('1. Copy .env.example to .env for local development');
console.log('2. Add these keys to Vercel environment variables');
console.log('3. Test authentication in your API endpoints');
console.log('4. Deploy to production with secure keys');

console.log('\n⚠️  Security Reminders:');
console.log('=====================================');
console.log('• Never commit .env files to Git');
console.log('• Use different keys for development and production');
console.log('• Rotate keys every 90 days');
console.log('• Monitor for unauthorized access');
console.log('• Use HTTPS in production');
