/**
 * Takes Android's retired bar calls out of the app as it is built: `Window.setStatusBarColor`, `setNavigationBarColor`, `setNavigationBarDividerColor` and setting
 * `layoutInDisplayCutoutMode`. Since Android 15 they do nothing, and Play warns about any app that still holds them (2026-12-25). None are ours: they sit in React
 * Native, Expo, react-native-screens, Google's Material library and androidx, so every library's classes go through this instead of a patch for each.
 * Older phones lose nothing: the bars are see-through by theme (AppTheme already, and React Native's pop-up windows below).
 */
const { withAppBuildGradle, withAndroidStyles } = require('expo/config-plugins');

const TAG = '// lookback-no-bar-colors';
const GRADLE = `
${TAG}
abstract class NoBarColors implements com.android.build.api.instrumentation.AsmClassVisitorFactory<com.android.build.api.instrumentation.InstrumentationParameters.None> {
    @Override
    org.objectweb.asm.ClassVisitor createClassVisitor(com.android.build.api.instrumentation.ClassContext context, org.objectweb.asm.ClassVisitor next) {
        return new NoBarColorsClass(next)
    }
    @Override
    boolean isInstrumentable(com.android.build.api.instrumentation.ClassData data) { return true }
}
class NoBarColorsClass extends org.objectweb.asm.ClassVisitor {
    NoBarColorsClass(org.objectweb.asm.ClassVisitor next) { super(org.objectweb.asm.Opcodes.ASM9, next) }
    @Override
    org.objectweb.asm.MethodVisitor visitMethod(int access, String name, String descriptor, String signature, String[] exceptions) {
        return new NoBarColorsMethod(super.visitMethod(access, name, descriptor, signature, exceptions))
    }
}
class NoBarColorsMethod extends org.objectweb.asm.MethodVisitor {
    static final Set<String> CALLS = ['setStatusBarColor', 'setNavigationBarColor', 'setNavigationBarDividerColor'] as Set<String>
    NoBarColorsMethod(org.objectweb.asm.MethodVisitor next) { super(org.objectweb.asm.Opcodes.ASM9, next) }
    @Override
    void visitMethodInsn(int opcode, String owner, String name, String descriptor, boolean isInterface) {
        // The window and the color it was given are dropped.
        if (owner == 'android/view/Window' && descriptor == '(I)V' && CALLS.contains(name)) super.visitInsn(org.objectweb.asm.Opcodes.POP2)
        else super.visitMethodInsn(opcode, owner, name, descriptor, isInterface)
    }
    @Override
    void visitFieldInsn(int opcode, String owner, String name, String descriptor) {
        if (opcode == org.objectweb.asm.Opcodes.PUTFIELD && name == 'layoutInDisplayCutoutMode') super.visitInsn(org.objectweb.asm.Opcodes.POP2)
        else super.visitFieldInsn(opcode, owner, name, descriptor)
    }
}
androidComponents {
    onVariants(selector().withBuildType('release')) { variant ->
        variant.instrumentation.transformClassesWith(NoBarColors, com.android.build.api.instrumentation.InstrumentationScope.ALL) {}
        variant.instrumentation.setAsmFramesComputationMode(com.android.build.api.instrumentation.FramesComputationMode.COPY_FRAMES)
    }
}
`;

/** React Native's pop-up windows, as it defines them, with a see-through bar at the foot too (its code used to set that). */
const DIALOG = {
  'android:windowNoTitle': 'true',
  'android:windowIsFloating': 'false',
  'android:windowBackground': '@android:color/transparent',
  'android:windowDrawsSystemBarBackgrounds': 'true',
  'android:statusBarColor': '@android:color/transparent',
  'android:navigationBarColor': '@android:color/transparent',
};

module.exports = function withoutBarColors(config) {
  const built = withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(TAG)) cfg.modResults.contents += GRADLE;
    return cfg;
  });
  return withAndroidStyles(built, (cfg) => {
    const styles = (cfg.modResults.resources.style = cfg.modResults.resources.style ?? []);
    const name = 'Theme.FullScreenDialog';
    const style = { $: { name }, item: Object.entries(DIALOG).map(([key, value]) => ({ $: { name: key }, _: value })) };
    const at = styles.findIndex((s) => s.$.name === name);
    if (at >= 0) styles[at] = style;
    else styles.push(style);
    return cfg;
  });
};
