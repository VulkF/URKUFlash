const { withAppBuildGradle } = require('expo/config-plugins');

// CNG-safe release signing. Credentials are injected by build-android.ps1,
// never committed or bundled in the client. Fails closed if credentials lack.
module.exports = function withReleaseSigning(config) {
  // EAS injects its own Android signing credentials during the cloud build.
  // Local scripts use the isolated internal keystore instead.
  if (process.env.EAS_BUILD === 'true' && !process.env.URKUFLASH_KEYSTORE_PATH) return config;
  return withAppBuildGradle(config, (result) => {
    if (result.modResults.language !== 'groovy') {
      throw new Error('URKUFlash release signing requires Groovy app/build.gradle');
    }
    const marker = '// URKUFlash internal release signing';
    if (!result.modResults.contents.includes(marker)) {
      result.modResults.contents += `
${marker}
android {
    signingConfigs {
        urkuflashRelease {
            def signingPath = System.getenv('URKUFLASH_KEYSTORE_PATH')
            if (signingPath) {
                storeFile file(signingPath)
                storePassword System.getenv('URKUFLASH_STORE_PASSWORD')
                keyAlias System.getenv('URKUFLASH_KEY_ALIAS')
                keyPassword System.getenv('URKUFLASH_KEY_PASSWORD')
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.urkuflashRelease
        }
    }
}
`;
    }
    return result;
  });
};
