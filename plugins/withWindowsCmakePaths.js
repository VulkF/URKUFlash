const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

// CMake hashes source-directory components when object paths exceed this limit.
// 250 leaves room for the fixed target directory + hash + filename. A lower
// limit such as 128 is below that fixed prefix and disables useful shortening.
module.exports = function withWindowsCmakePaths(config) {
  config = withGradleProperties(config, (result) => {
    // ExpoRootProjectPlugin propagates this supported property to every Android
    // module, including reanimated/worklets that run separate CMake processes.
    const key = 'expo.android.cmakeObjectPathMax';
    result.modResults = result.modResults.filter((item) => item.type !== 'property' || item.key !== key);
    result.modResults.push({ type: 'property', key, value: '250' });
    return result;
  });
  return withAppBuildGradle(config, (result) => {
    const marker = '// URKUFlash Windows CMake object path limit';
    if (result.modResults.language !== 'groovy') throw new Error('URKUFlash CMake configuration requires Groovy');
    if (!result.modResults.contents.includes(marker)) {
      result.modResults.contents += `
${marker}
android {
    defaultConfig {
        externalNativeBuild {
            cmake {
                arguments "-DCMAKE_OBJECT_PATH_MAX=250"
            }
        }
    }
}
`;
    }
    return result;
  });
};
