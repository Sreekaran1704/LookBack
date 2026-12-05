// Fills in what app.json can't know: Google sign-in on iPhone needs the reversed iOS OAuth client id as a URL scheme.
// Set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID (in .env and the EAS environment); without it the placeholder stays and Google
// sign-in is simply off on iPhone (googleAuth.ts), while Sign in with Apple still works.
module.exports = ({ config }) => {
  const iosClient = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
  const scheme = iosClient ? `com.googleusercontent.apps.${iosClient.replace(/\.apps\.googleusercontent\.com$/, '')}` : null;
  if (!scheme) return config;
  return {
    ...config,
    plugins: config.plugins.map((p) =>
      Array.isArray(p) && p[0] === 'react-native-nitro-google-signin' ? [p[0], { ...p[1], iosUrlScheme: scheme }] : p,
    ),
  };
};
