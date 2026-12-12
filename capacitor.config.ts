import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.impulsoclaro.app',
  appName: 'ImpulsoClaro',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
