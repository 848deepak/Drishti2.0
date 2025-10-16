// Debug script to test auth system
require('dotenv').config({ path: '.env.local' });

console.log('🔍 Debugging Auth System...\n');

// Test 1: Environment variables
console.log('1. Environment Variables:');
console.log('   JWT_SECRET:', process.env.JWT_SECRET ? 'SET' : 'NOT SET');
console.log('   ENCRYPTION_KEY:', process.env.ENCRYPTION_KEY ? 'SET' : 'NOT SET');
console.log('   SUPABASE_URL:', process.env.SUPABASE_URL ? 'SET' : 'NOT SET');
console.log('   SUPABASE_ANON_KEY:', process.env.SUPABASE_ANON_KEY ? 'SET' : 'NOT SET');

// Test 2: Auth service initialization
console.log('\n2. Testing Auth Service:');
try {
  const { authService, encryptionService } = require('./lib/auth');
  console.log('   ✅ Auth service loaded successfully');
  
  // Test password hashing
  const hash = encryptionService.hashPassword('test123');
  console.log('   ✅ Password hashing works:', hash.substring(0, 20) + '...');
  
  // Test password verification
  const isValid = encryptionService.verifyPassword('test123', hash);
  console.log('   ✅ Password verification works:', isValid);
  
  // Test JWT generation
  const token = authService.generateToken({
    userId: 'test-user-id',
    role: 'user',
    permissions: ['user']
  });
  console.log('   ✅ JWT generation works:', token.substring(0, 20) + '...');
  
} catch (error) {
  console.log('   ❌ Auth service error:', error.message);
}

// Test 3: Supabase connection
console.log('\n3. Testing Supabase Connection:');
try {
  const { getSupabase } = require('./lib/supabase');
  const supabase = getSupabase();
  console.log('   ✅ Supabase client created');
  
  // Test database connection
  supabase.from('users').select('count').limit(1).then(({ data, error }) => {
    if (error) {
      console.log('   ❌ Database connection error:', error.message);
    } else {
      console.log('   ✅ Database connection works');
    }
  }).catch(err => {
    console.log('   ❌ Database connection error:', err.message);
  });
  
} catch (error) {
  console.log('   ❌ Supabase error:', error.message);
}

console.log('\n🔍 Debug complete. Check the results above.');

