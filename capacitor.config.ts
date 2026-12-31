import type { CapacitorConfig } from "@capacitor/cli";

// appId is the permanent store identity (Android applicationId / iOS bundle ID).
// Change it before the first store upload if you want a different one; it cannot change afterwards.
const config: CapacitorConfig = {
  appId: "com.pkennedy.swarmseason",
  appName: "Swarm Seasons",
  webDir: "dist",
  backgroundColor: "#141a12",
  android: {
    backgroundColor: "#141a12",
  },
  ios: {
    backgroundColor: "#141a12",
    contentInset: "never",
  },
  plugins: {
    SystemBars: {
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
      style: "DARK",
      hidden: true,
    },
    SplashScreen: {
      launchShowDuration: 800,
      launchAutoHide: true,
      backgroundColor: "#141a12",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
  },
};

export default config;
