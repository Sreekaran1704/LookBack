package expo.modules.lookbackaudio

import android.content.Context
import android.content.Intent
import android.os.Build
import android.media.AudioFormat
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.annotation.RequiresApi

/**
 * Android's own speech reader, the kind that only ever runs on the phone (`createOnDeviceSpeechRecognizer`): words come while they're being said.
 * It stops by itself at a pause, so it's started again until the person is done; `heard` keeps what was settled before. Everything here runs on the main thread, as Android asks.
 */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
class Listener(
  private val context: Context,
  private val language: String,
  /** Names it should know how to spell. */
  private val names: List<String>,
  private val onWords: (said: String) -> Unit,
  private val onLevel: (db: Float) -> Unit,
  private val onEnd: (said: String, error: Int?) -> Unit,
) : RecognitionListener {
  private var recognizer: SpeechRecognizer? = null
  private var settled = ""
  private var saying = ""
  private var wanted = true
  /** Errors in a row with nothing heard between them: past a few it isn't a pause but a fault. */
  private var failures = 0
  private var everHeard = false
  /** Ours, so the waveform is the real sound; null when it couldn't be had, or this reader only listens for itself. */
  private var mic: Microphone? = null
  private var feeding: ParcelFileDescriptor? = null

  fun begin() {
    mic = Microphone(onLevel).takeIf { it.start() }
    start()
  }

  private fun quiet() {
    mic?.stop()
    mic = null
    feeding?.close()
    feeding = null
  }

  private fun start() {
    recognizer?.destroy()
    feeding?.close()
    feeding = mic?.feed()
    recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context).also {
      it.setRecognitionListener(this)
      it.startListening(intent(language).apply {
        if (names.isNotEmpty()) putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(names))
        feeding?.let { sound ->
          putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, sound)
          putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
          putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
          putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, Microphone.RATE)
        }
      })
    }
  }

  /** Done: what's in the air is settled first, then `onEnd`. */
  fun stop() {
    wanted = false
    // Fed by us, it settles when the sound ends; listening for itself, when it's told to.
    if (mic != null) mic?.stop() else recognizer?.stopListening()
  }

  fun cancel() {
    wanted = false
    quiet()
    recognizer?.cancel()
    recognizer?.destroy()
    recognizer = null
  }

  private fun all() = listOf(settled, saying).filter { it.isNotBlank() }.joinToString(" ")

  private fun settle(results: Bundle?) {
    val words = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
    if (words.isNotEmpty()) saying = words
    settled = all()
    saying = ""
    failures = 0
    onWords(settled)
  }

  private fun finish(error: Int?) {
    val it = recognizer ?: return
    recognizer = null
    it.destroy()
    quiet()
    onEnd(all(), error)
  }

  override fun onPartialResults(partialResults: Bundle?) {
    val words = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
    if (words.isEmpty()) return
    saying = words
    everHeard = true
    failures = 0
    onWords(all())
  }

  override fun onSegmentResults(segmentResults: Bundle) = settle(segmentResults)
  override fun onEndOfSegmentedSession() { if (wanted) start() else finish(null) }
  override fun onResults(results: Bundle?) {
    settle(results)
    if (wanted) start() else finish(null)
  }

  override fun onError(error: Int) {
    // Whatever was being said when it stopped is kept as it was last read.
    settled = all()
    saying = ""
    failures += 1
    // A reader that can't take our sound fails at once: it listens for itself from then on.
    if (wanted && mic != null && !everHeard && error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) quiet()
    val pause = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
    if (wanted && (pause || failures < 3) && error != SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) start()
    else finish(if (pause || !wanted) null else error)
  }

  /** Its own figure (about -2 to 10) comes only now and then; used when the sound isn't ours. */
  override fun onRmsChanged(rmsdB: Float) { if (mic == null) onLevel((rmsdB - 10f) * 4f) }
  override fun onReadyForSpeech(params: Bundle?) {}
  override fun onBeginningOfSpeech() {}
  override fun onBufferReceived(buffer: ByteArray?) {}
  override fun onEndOfSpeech() {}
  override fun onEvent(eventType: Int, params: Bundle?) {}

  companion object {
    /** It ends a stretch of listening only after this much silence. */
    private const val SILENCE_MS = 60_000

    fun available(context: Context) =
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

    fun intent(language: String) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
      putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
      putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS)
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, SILENCE_MS)
    }

    /** The languages it can hear now, and those Android can fetch for it. */
    fun languages(context: Context, done: (ready: List<String>, fetchable: List<String>) -> Unit) {
      val it = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
      it.checkRecognitionSupport(intent("en-US"), context.mainExecutor, object : RecognitionSupportCallback {
        override fun onSupportResult(support: RecognitionSupport) {
          done(support.installedOnDeviceLanguages, support.supportedOnDeviceLanguages + support.pendingOnDeviceLanguages)
          it.destroy()
        }
        override fun onError(error: Int) { done(emptyList(), emptyList()); it.destroy() }
      })
    }

    fun fetch(context: Context, language: String) {
      val it = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
      it.triggerModelDownload(intent(language))
      it.destroy()
    }
  }
}
