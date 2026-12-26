package expo.modules.lookbackaudio

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.ParcelFileDescriptor
import java.io.OutputStream
import kotlin.concurrent.thread
import kotlin.math.abs
import kotlin.math.log10

/** The microphone, held for as long as the person speaks: its loudness 25 times a second, and its sound handed to whichever stretch of reading is on (`feed`). */
class Microphone(private val onLevel: (db: Float) -> Unit) {
  @Volatile private var on = false
  @Volatile private var out: OutputStream? = null
  private var recorder: AudioRecord? = null
  /** Sound between two stretches, so nothing said in the gap is lost. */
  private val waiting = ArrayDeque<ByteArray>()

  @SuppressLint("MissingPermission")
  fun start(): Boolean {
    val mono = AudioFormat.CHANNEL_IN_MONO
    val pcm = AudioFormat.ENCODING_PCM_16BIT
    val smallest = AudioRecord.getMinBufferSize(RATE, mono, pcm)
    if (smallest <= 0) return false
    val it = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, mono, pcm, maxOf(smallest, RATE))
    if (it.state != AudioRecord.STATE_INITIALIZED) { it.release(); return false }
    try { it.startRecording() } catch (e: IllegalStateException) { it.release(); return false }
    recorder = it
    on = true
    thread(name = "lettersplus-mic") {
      val piece = ByteArray(RATE * 2 / PIECES)
      while (on) {
        val n = it.read(piece, 0, piece.size)
        if (n <= 0) break
        var peak = 1
        for (i in 0 until n - 1 step 2) peak = maxOf(peak, abs((piece[i + 1].toInt() shl 8) or (piece[i].toInt() and 0xff)))
        onLevel(20f * log10(peak / 32768f))
        synchronized(waiting) {
          waiting.addLast(piece.copyOf(n))
          while (waiting.size > PIECES * 5) waiting.removeFirst()
        }
        pass()
      }
      it.stop()
      it.release()
      close()
    }
    return true
  }

  private fun pass() {
    val to = out ?: return
    try {
      while (true) to.write(synchronized(waiting) { waiting.removeFirstOrNull() } ?: break)
    } catch (e: java.io.IOException) {
      // That stretch has ended; what comes next waits for the following one.
      if (out === to) out = null
    }
  }

  /** The end the reader listens at, for one stretch of reading. */
  fun feed(): ParcelFileDescriptor {
    val (from, to) = ParcelFileDescriptor.createPipe()
    val before = out
    out = ParcelFileDescriptor.AutoCloseOutputStream(to)
    try { before?.close() } catch (e: java.io.IOException) { }
    return from
  }

  /** No more sound: the reader sees the end of it and settles the last words. */
  fun stop() { on = false }

  private fun close() {
    pass()
    try { out?.close() } catch (e: java.io.IOException) { }
    out = null
  }

  companion object {
    const val RATE = 16_000
    private const val PIECES = 25
  }
}
