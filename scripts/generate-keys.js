#!/usr/bin/env node

/**
 * Security Key Generator for Emergency Response Platform
 * 
 * This script generates secure JWT secrets and encryption keys
 * for production deployment.
 */

const crypto = require('crypto');

console.log('🔐 Generating Security Keys for Emergency Response Platform\n');

// Generate JWT Secret (256-bit random string)
const jwtSecret = crypto.randomBytes(32).toString('hex');
console.log('JWT_SECRET=' + jwtSecret);

// Generate Encryption Key (256-bit for AES-256)
const encryptionKey = crypto.randomBytes(32).toString('hex');
console.log('ENCRYPTION_KEY=' + encryptionKey);

// Generate additional security keys
const apiKey = crypto.randomBytes(16).toString('hex');
console.log('API_KEY=' + apiKey);

console.log('\n📋 Copy these values to your .env file:');
console.log('=====================================');
console.log(`JWT_SECRET=${jwtSecret}`);
console.log(`ENCRYPTION_KEY=${encryptionKey}`);
console.log(`API_KEY=${apiKey}`);

console.log('\n⚠️  IMPORTANT SECURITY NOTES:');
console.log('=====================================');
console.log('1. Keep these keys SECRET - never commit to Git');
console.log('2. Use different keys for development and production');
console.log('3. Store production keys securely (Vercel environment variables)');
console.log('4. Rotate keys regularly (every 90 days recommended)');
console.log('5. Use strong, unique passwords for all accounts');

console.log('\n🚀 Next Steps:');
console.log('=====================================');
console.log('1. Copy the keys above to your .env file');
console.log('2. Add them to Vercel environment variables for production');
console.log('3. Test authentication in your application');
console.log('4. Document key rotation schedule');

console.log('\n✅ Keys generated successfully!');
