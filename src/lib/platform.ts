export type AppPlatform = 'web' | 'android' | 'ios';

declare const __SG_APP_PLATFORM__: AppPlatform | undefined;
declare const __SG_ADSENSE_ENABLED__: boolean | undefined;

/**
 * Resolves the compiled platform target.
 * Native Android/iOS builds set BUILD_TARGET=android|ios at Vite compile time,
 * physically excluding AdSense scripts & ad rewards from those bundles.
 */
export function getAppPlatform(): AppPlatform {
  try {
    if (typeof __SG_APP_PLATFORM__ === 'string') {
      if (__SG_APP_PLATFORM__ === 'android') return 'android';
      if (__SG_APP_PLATFORM__ === 'ios') return 'ios';
      return 'web';
    }
  } catch {
    // Fallback for Node unit tests
  }
  return 'web';
}

export function isWebAdSenseAllowed(): boolean {
  try {
    if (typeof __SG_ADSENSE_ENABLED__ === 'boolean') {
      return __SG_ADSENSE_ENABLED__ && getAppPlatform() === 'web';
    }
  } catch {
    // Fallback
  }
  return getAppPlatform() === 'web';
}

export function isRewardedAdsAllowed(): boolean {
  return isWebAdSenseAllowed();
}

export function getPlatformPolicySummary(platform: AppPlatform = getAppPlatform()): {
  platform: AppPlatform;
  adsenseStatus: string;
  rewardedAdsPolicy: string;
} {
  if (platform === 'android') {
    return {
      platform: 'android',
      adsenseStatus: 'Excluded at build time (Google Play policy compliant)',
      rewardedAdsPolicy: 'AdSense-based rewards excluded. Use Google Play Billing / AdMob Mobile SDK separately.',
    };
  }
  if (platform === 'ios') {
    return {
      platform: 'ios',
      adsenseStatus: 'Excluded at build time (Apple App Store policy compliant)',
      rewardedAdsPolicy: 'AdSense-based rewards excluded. Use StoreKit / native AdMob SDK separately.',
    };
  }
  return {
    platform: 'web',
    adsenseStatus: 'Enabled on Web build only (ca-pub-3576465233830947)',
    rewardedAdsPolicy: 'Web rewarded ads require Google Ad Manager (GPT) rewarded unit + server verification. Ordinary AdSense display ads are never used for rewards.',
  };
}
