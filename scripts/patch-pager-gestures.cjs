const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..', 'node_modules', 'react-native-pager-view');
const source = join(root, 'android', 'src', 'main', 'java', 'com', 'reactnativepagerview', 'ComposePagerView.kt');
const marker = '// LookBack: lock a tab gesture to the first intentional axis.';
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const baseline = readFileSync(source, 'utf8');

const LOCK_FIELDS = `  private var touchAxis = TouchAxis.Pending
  private val touchProperties = arrayOf(MotionEvent.PointerProperties())
  private val touchCoords = arrayOf(MotionEvent.PointerCoords())
  private var initialTouchX = 0f`;
const LOCKED_MOVE = `    // Compose reads raw coordinates. Rebuild the move in screen space, keeping every
    // batched sample and its timestamp for Android's drag and fling velocity tracker.
    val horizontal = touchAxis == TouchAxis.Horizontal
    val historySize = event.historySize
    if (historySize == 0 && (if (horizontal) dy else dx) == 0f) {
      return super.dispatchTouchEvent(event)
    }
    val originX = event.rawX - event.x
    val originY = event.rawY - event.y
    event.getPointerProperties(0, touchProperties[0])

    fun readSample(index: Int): Long {
      val sample = touchCoords[0]
      val historical = index < historySize
      if (historical) event.getHistoricalPointerCoords(0, index, sample)
      else event.getPointerCoords(0, sample)
      sample.x = (if (horizontal) sample.x else initialTouchX) + originX
      sample.y = (if (horizontal) initialTouchY else sample.y) + originY
      return if (historical) event.getHistoricalEventTime(index) else event.eventTime
    }

    val firstTime = readSample(0)
    val locked = MotionEvent.obtain(
      event.downTime, firstTime, event.action, 1, touchProperties, touchCoords,
      event.metaState, event.buttonState, event.xPrecision, event.yPrecision,
      event.deviceId, event.edgeFlags, event.source, event.flags
    )
    return try {
      for (index in 1..historySize) {
        val time = readSample(index)
        locked.addBatch(time, touchCoords, event.metaState)
      }
      locked.offsetLocation(-originX, -originY)
      super.dispatchTouchEvent(locked)
    } finally {
      locked.recycle()
    }`;

if (version !== '9.0.7') {
  throw new Error(`Review LookBack’s pager gesture patch for react-native-pager-view ${version}.`);
}
if (baseline.includes('private val touchProperties')) process.exit(0);
if (baseline.includes(marker)) {
  const originalFields = '  private var touchAxis = TouchAxis.Pending\n  private var initialTouchX = 0f';
  const start = baseline.indexOf('    val correctingX =');
  const finish = baseline.indexOf('\n  }\n\n  override fun canScrollHorizontally', start);
  if (start < 0 || finish < 0 || !baseline.includes(originalFields)) {
    throw new Error('Could not upgrade the existing LookBack pager patch.');
  }
  const updated = baseline.replace(baseline.slice(start, finish), LOCKED_MOVE).replace(originalFields, LOCK_FIELDS);
  writeFileSync(source, updated);
  process.exit(0);
}

function replaceOnce(text, before, after) {
  if (text.indexOf(before) === -1 || text.indexOf(before) !== text.lastIndexOf(before)) {
    throw new Error('Could not locate the expected pager touch code.');
  }
  return text.replace(before, after);
}

let patched = replaceOnce(baseline, '  private var initialTouchX = 0f', `  private enum class TouchAxis { Pending, Horizontal, Vertical, MultiTouch }

${LOCK_FIELDS}`);
patched = replaceOnce(patched, '        initialTouchX = event.x', `        touchAxis = TouchAxis.Pending
        initialTouchX = event.x`);
patched = replaceOnce(patched,
  '      MotionEvent.ACTION_MOVE -> updateSameOrientationAncestorsGestureStateForMove(event)',
  `      MotionEvent.ACTION_POINTER_DOWN -> touchAxis = TouchAxis.MultiTouch
      MotionEvent.ACTION_MOVE -> {
        updateSameOrientationAncestorsGestureStateForMove(event)
        if (orientationState.value == Orientation.Horizontal) {
          return dispatchDirectionLockedMove(event)
        }
      }`);
patched = replaceOnce(patched,
  '  override fun canScrollHorizontally(direction: Int): Boolean {',
  `  ${marker}
  // Preserve the real down/up and Android’s native drag and fling. Hold the minor axis
  // at the starting coordinate before Compose or the embedded vertical ScrollView sees the move.
  private fun dispatchDirectionLockedMove(event: MotionEvent): Boolean {
    if (touchAxis == TouchAxis.MultiTouch || event.pointerCount != 1) {
      return super.dispatchTouchEvent(event)
    }

    val dx = event.x - initialTouchX
    val dy = event.y - initialTouchY
    if (touchAxis == TouchAxis.Pending) {
      val horizontal = dx.absoluteValue
      val vertical = dy.absoluteValue
      touchAxis = when {
        horizontal > touchSlop && horizontal > vertical * 1.35f -> TouchAxis.Horizontal
        vertical > touchSlop -> TouchAxis.Vertical
        else -> TouchAxis.Pending
      }
    }

${LOCKED_MOVE}
  }

  override fun canScrollHorizontally(direction: Int): Boolean {`);
writeFileSync(source, patched);
