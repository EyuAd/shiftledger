const { withAppBuildGradle } = require('expo/config-plugins');

const marker = '// ShiftLedger local release signing';
module.exports = function withLocalSigning(config) {
  return withAppBuildGradle(config, mod => {
    if (mod.modResults.language !== 'groovy') throw new Error('Local signing requires a Groovy Android build file.');
    if (!mod.modResults.contents.includes(marker)) {
      mod.modResults.contents += `
${marker}
// Read secrets at build time; never include them in generated source or app config.
def shiftLedgerKeystore = System.getenv("SHIFTLEDGER_KEYSTORE_PATH")
if (shiftLedgerKeystore) {
    def shiftLedgerPassword = System.getenv("SHIFTLEDGER_KEYSTORE_PASSWORD")
    if (!shiftLedgerPassword) throw new GradleException("Missing local signing password")
    android.signingConfigs.create("shiftledgerLocal") {
        storeFile file(shiftLedgerKeystore)
        storePassword shiftLedgerPassword
        keyAlias "shiftledger"
        keyPassword shiftLedgerPassword
    }
    android.buildTypes.release.signingConfig = android.signingConfigs.shiftledgerLocal
} else if (System.getenv("SHIFTLEDGER_UNSIGNED_BUILD") == "1") {
    // The CI compiler receives no private key. Sign its artifact locally.
    android.buildTypes.release.signingConfig = null
}
`;
    }
    return mod;
  });
};
