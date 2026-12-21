import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.besta.app',
  appName: 'BESTA',
  webDir: 'dist/public',
  server: {
    androidScheme: 'https',
    // The app loads the live store, so website updates reach app users
    // without a new Play Store release.
    url: 'https://bestafashion.in',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#000000',
      showSpinner: false,
      androidSplashResourceName: 'splash',
      iosSplashResourceName: 'splash',
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#000000',
    },
  },
};

export default config;
