/**
 * Skia's TextureView showed only every other frame at 120 Hz (2026-12-25; the startup's paper moved at 60 while Home behind it moved at 120, and the two jerked against each other).
 *
 * Skia draws in a frame's animation step. Android tells the view "a new picture is there" only if the one before has been taken, and by a message that comes after the frame:
 * picture B, drawn before the frame that shows A, takes A's place without a word, is shown, and so nobody asks for the next frame's. While pictures follow each other closely,
 * the view now asks each frame by itself, and stops as soon as they don't.
 */
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..', 'node_modules', '@shopify', 'react-native-skia');
const source = join(root, 'android', 'src', 'main', 'java', 'com', 'reactnative', 'skia', 'SkiaTextureView.java');
const marker = '// Lettersplus: every frame, not every other one.';
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const CHECKED = '2.14.0';

const text = readFileSync(source, 'utf8');
if (text.includes(marker)) process.exit(0);
if (version !== CHECKED) throw new Error(`Review Lettersplus's frame patch for react-native-skia ${version} (written for ${CHECKED}).`);

const from = '    public void onSurfaceTextureUpdated(@NonNull SurfaceTexture surface) {\n';
const fields = '    private long _prevTimestamp = 0;\n';
if (!text.includes(from) || !text.includes(fields)) throw new Error('SkiaTextureView.java has changed: review scripts/patch-skia-frames.cjs.');
writeFileSync(source, text
  .replace(fields, `${fields}
    ${marker}
    /** Pictures closer together than this are a motion at full pace (every other frame of a 60 Hz screen too); slower ones (24 a second) announce themselves. */
    private static final long CLOSE_NS = 37_000_000L;
    /** Frames without a new picture before it stops asking. */
    private static final int EMPTY_MAX = 2;
    private long mLastShown = 0;
    private int mEmpty = 0;
    private boolean mAsking = false;
    private boolean mFast = false;
    private final Runnable mAsk = () -> {
        mAsking = false;
        SurfaceTexture texture = getSurfaceTexture();
        if (texture == null || !isAttachedToWindow()) return;
        long shown = texture.getTimestamp();
        long gap = shown - mLastShown;
        mEmpty = gap == 0 ? mEmpty + 1 : 0;
        mLastShown = shown;
        boolean moving = gap <= CLOSE_NS && mEmpty <= EMPTY_MAX;
        // A motion nobody touches is slowed down by the phone; a view may ask for its own pace (Android 15).
        if (moving != mFast && android.os.Build.VERSION.SDK_INT >= 35) {
            mFast = moving;
            setRequestedFrameRate(moving ? 120f : REQUESTED_FRAME_RATE_CATEGORY_DEFAULT);
        }
        if (!moving) return;
        // The only public way to have the view take the newest picture: there and back changes nothing else.
        boolean opaque = isOpaque();
        setOpaque(!opaque);
        setOpaque(opaque);
    };
`)
  .replace(from, `${from}        if (!mAsking) {
            mAsking = true;
            postOnAnimation(mAsk);
        }
`));
