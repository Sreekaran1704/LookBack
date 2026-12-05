import * as AppleAuthentication from 'expo-apple-authentication';
import { useTheme } from '../theme';

/**
 * Apple's own "Continue with Apple" button (App Store rule 4.8 wants it beside Google, at least as prominent). Apple
 * draws it; we only give it the diary's control size and corner. Our cards are light paper, so the black one reads.
 * Only shown where `AccountStatus.appleAvailable` (iPhone with sharing set up); on Android it renders nothing.
 */
export function AppleSignInButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const { control } = useTheme();
  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={control.radius}
      style={{ height: control.height, width: '100%', opacity: disabled ? 0.5 : 1 }}
      onPress={disabled ? () => undefined : onPress}
    />
  );
}
