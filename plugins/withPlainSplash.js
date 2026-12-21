const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("@expo/config-plugins");

function withPlainSplash(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const dir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res/values-v31",
      );
      fs.mkdirSync(dir, { recursive: true });
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <style name="Theme.App.SplashScreen" parent="AppTheme">
    <item name="android:windowBackground">#07080B</item>
    <item name="android:windowSplashScreenBackground">#07080B</item>
    <item name="android:windowSplashScreenAnimatedIcon">@android:color/transparent</item>
    <item name="android:windowSplashScreenIconBackgroundColor">#07080B</item>
  </style>
</resources>
`;
      fs.writeFileSync(path.join(dir, "styles.xml"), xml);
      return cfg;
    },
  ]);
}

module.exports = withPlainSplash;
