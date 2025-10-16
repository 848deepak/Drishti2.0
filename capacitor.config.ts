import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.citysos.app',
  appName: 'Hazard Management System',
  webDir: 'out',
  server: {
    url: 'http://localhost:3000',
    cleartext: true
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#0f172a',
      showSpinner: true,
      spinnerColor: '#ef4444'
    },
    StatusBar: {
      style: 'default',
      backgroundColor: '#0f172a'
    }
  }
};

export default config;
