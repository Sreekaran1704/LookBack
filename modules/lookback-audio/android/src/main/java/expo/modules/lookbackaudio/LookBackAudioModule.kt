package expo.modules.lookbackaudio

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Turns a recording (m4a, wav…) into what speech models read: 16 kHz mono float samples, written as raw little-endian
 * float32 to a file (a minute is ~3.8 MB, too much to pass to JS as a list). Runs on a background thread.
 */
class LookBackAudioModule : Module() {
  private var listener: Listener? = null
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LookBackAudio")

    /** Decodes `input` to 16 kHz mono float32 at `output`; returns the number of samples. */
    AsyncFunction("decodeTo16kMono") { input: String, output: String ->
      decode(Uri.parse(input).path ?: input, Uri.parse(output).path ?: output)
    }

    Events("onWords", "onLevel", "onEnd")

    Function("canListen") { Listener.available(context) }

    /** The languages Android's on-phone reader has ({ ready, fetchable }). */
    AsyncFunction("listenLanguages") { promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !Listener.available(context)) promise.resolve(mapOf("ready" to emptyList<String>(), "fetchable" to emptyList<String>()))
      else Listener.languages(context) { ready, fetchable -> promise.resolve(mapOf("ready" to ready, "fetchable" to fetchable)) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("fetchLanguage") { language: String ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Listener.fetch(context, language)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startListening") { language: String, names: List<String> ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        listener?.cancel()
        listener = Listener(context, language, names,
          { sendEvent("onWords", mapOf("said" to it)) },
          { sendEvent("onLevel", mapOf("db" to it)) },
          { said, error -> listener = null; sendEvent("onEnd", mapOf("said" to said, "error" to error)) },
        ).also { it.begin() }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopListening") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) listener?.stop()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancelListening") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) listener?.cancel()
      listener = null
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      val left = listener
      listener = null
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Handler(Looper.getMainLooper()).post { left?.cancel() }
    }
  }

  private fun decode(input: String, output: String): Int {
    val extractor = MediaExtractor()
    extractor.setDataSource(input)
    val track = (0 until extractor.trackCount).first {
      extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
    }
    extractor.selectTrack(track)
    val format = extractor.getTrackFormat(track)
    val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
    codec.configure(format, null, null, 0)
    codec.start()

    var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    var float = false
    val mono = ArrayList<Float>(rate * 60)
    val info = MediaCodec.BufferInfo()
    var inputDone = false
    var outputDone = false
    while (!outputDone) {
      if (!inputDone) {
        val i = codec.dequeueInputBuffer(10_000)
        if (i >= 0) {
          val n = extractor.readSampleData(codec.getInputBuffer(i)!!, 0)
          if (n < 0) {
            codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            codec.queueInputBuffer(i, 0, n, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }
      val o = codec.dequeueOutputBuffer(info, 10_000)
      if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        val f = codec.outputFormat
        rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        float = f.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
          f.getInteger(MediaFormat.KEY_PCM_ENCODING) == android.media.AudioFormat.ENCODING_PCM_FLOAT
      } else if (o >= 0) {
        val buf = codec.getOutputBuffer(o)!!.order(ByteOrder.LITTLE_ENDIAN)
        buf.position(info.offset)
        buf.limit(info.offset + info.size)
        if (float) {
          val fb = buf.asFloatBuffer()
          while (fb.remaining() >= channels) {
            var s = 0f
            repeat(channels) { s += fb.get() }
            mono.add(s / channels)
          }
        } else {
          val sb = buf.asShortBuffer()
          while (sb.remaining() >= channels) {
            var s = 0f
            repeat(channels) { s += sb.get() / 32768f }
            mono.add(s / channels)
          }
        }
        codec.releaseOutputBuffer(o, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
      }
    }
    codec.stop()
    codec.release()
    extractor.release()

    // Linear resample to 16 kHz.
    val target = 16_000
    val count = if (rate == target) mono.size else (mono.size.toLong() * target / rate).toInt()
    val out = ByteBuffer.allocate(count * 4).order(ByteOrder.LITTLE_ENDIAN)
    for (k in 0 until count) {
      val pos = k.toDouble() * rate / target
      val a = pos.toInt().coerceAtMost(mono.size - 1)
      val b = (a + 1).coerceAtMost(mono.size - 1)
      val t = (pos - a).toFloat()
      out.putFloat(mono[a] * (1 - t) + mono[b] * t)
    }
    File(output).parentFile?.mkdirs()
    BufferedOutputStream(FileOutputStream(output)).use { it.write(out.array()) }
    return count
  }
}
