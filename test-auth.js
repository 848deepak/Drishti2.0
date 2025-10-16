// Simple test script to verify auth system works
const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:3000';

async function testAuth() {
  console.log('🧪 Testing Authentication System...\n');

  try {
    // Test 1: Signup
    console.log('1. Testing user signup...');
    const signupResponse = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test User',
        phone: '+919999900000',
        email: 'test@example.com',
        role: 'user',
        password: 'test123'
      })
    });

    const signupData = await signupResponse.json();
    console.log('Signup response:', signupData);

    if (!signupData.success) {
      console.error('❌ Signup failed:', signupData.error);
      return;
    }

    console.log('✅ Signup successful');

    // Test 2: Login
    console.log('\n2. Testing user login...');
    const loginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: '+919999900000',
        password: 'test123'
      })
    });

    const loginData = await loginResponse.json();
    console.log('Login response:', loginData);

    if (!loginData.success) {
      console.error('❌ Login failed:', loginData.error);
      return;
    }

    console.log('✅ Login successful');
    console.log('Token:', loginData.data.token.substring(0, 20) + '...');

    // Test 3: Get user profile
    console.log('\n3. Testing user profile...');
    const profileResponse = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: {
        'Authorization': `Bearer ${loginData.data.token}`
      }
    });

    const profileData = await profileResponse.json();
    console.log('Profile response:', profileData);

    if (!profileData.success) {
      console.error('❌ Profile fetch failed:', profileData.error);
      return;
    }

    console.log('✅ Profile fetch successful');
    console.log('User:', profileData.data.user);

    console.log('\n🎉 All auth tests passed!');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testAuth();

