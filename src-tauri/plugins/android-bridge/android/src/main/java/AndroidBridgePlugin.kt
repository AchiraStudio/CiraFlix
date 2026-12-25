package com.ciraflix.bridge

import android.app.Activity
import android.content.ActivityNotFoundException
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.view.InputDevice
import android.view.MotionEvent
import android.webkit.WebView
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Fixed here on purpose: the web layer cannot influence what is downloaded.
private const val RELEASES = "https://github.com/AchiraStudio/CiraFlix/releases"
private const val MANIFEST_URL = "$RELEASES/latest/download/android.json"
private const val STATUS_ACTION = "com.ciraflix.bridge.STATUS"

// Secrets are encrypted with a key that never leaves the Android Keystore.
private const val KEY_ALIAS = "ciraflix.secrets"
private const val SECRETS_FILE = "ciraflix.secrets"
private const val CIPHER = "AES/GCM/NoPadding"
private const val IV_BYTES = 12

@InvokeArg
class SecretArgs {
    lateinit var name: String
    lateinit var value: String
}

@InvokeArg
class SecretName {
    lateinit var name: String
}

@InvokeArg
class AdBlockingArgs {
    var enabled: Boolean = true
}

@InvokeArg
class TapArgs {
    var x: Double = 0.0
    var y: Double = 0.0
}

@InvokeArg
class UrlArgs {
    lateinit var url: String
}

@InvokeArg
class InstallArgs {
    lateinit var onProgress: Channel
}

private class Release(val version: String, val notes: String, val url: String, val sha256: String)

@TauriPlugin
class AndroidBridgePlugin(private val activity: Activity) : Plugin(activity) {
    private var page: WebView? = null

    override fun load(webView: WebView) {
        page = webView
        // Posted so it runs after Tauri has installed its own client, which this one wraps.
        webView.post { PlayerWebChromeClient.install(activity, webView) }
    }

    @Command
    fun setAdBlocking(invoke: Invoke) {
        PlayerWebChromeClient.blockAds = invoke.parseArgs(AdBlockingArgs::class.java).enabled
        invoke.resolve()
    }

    /** For remote controls: a touch the player frame counts as a real click. */
    @Command
    fun tap(invoke: Invoke) {
        val args = invoke.parseArgs(TapArgs::class.java)
        val view = page ?: return invoke.reject("The page is not ready.")
        view.post {
            val start = SystemClock.uptimeMillis()
            for ((action, delay) in listOf(MotionEvent.ACTION_DOWN to 0L, MotionEvent.ACTION_UP to 50L)) {
                val event = MotionEvent.obtain(start, start + delay, action, args.x.toFloat(), args.y.toFloat(), 0)
                event.source = InputDevice.SOURCE_TOUCHSCREEN
                view.dispatchTouchEvent(event)
                event.recycle()
            }
            invoke.resolve()
        }
    }

    @Command
    fun openUrl(invoke: Invoke) {
        val url = Uri.parse(invoke.parseArgs(UrlArgs::class.java).url)
        try {
            // Its own task, so returning to CiraFlix does not have to close the browser.
            activity.startActivity(Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            invoke.resolve()
        } catch (error: ActivityNotFoundException) {
            invoke.reject("No browser was found on this device.")
        }
    }

    @Command
    fun check(invoke: Invoke) = inBackground(invoke) {
        val release = fetchRelease()
        val installed = activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "0.0.0"
        val result = JSObject()
        if (isNewer(release.version, installed)) {
            result.put("version", release.version)
            result.put("notes", release.notes)
        }
        invoke.resolve(result)
    }

    @Command
    fun install(invoke: Invoke) {
        val progress = invoke.parseArgs(InstallArgs::class.java).onProgress

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            activity.startActivity(
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
            )
            invoke.reject("Allow CiraFlix to install apps, then tap Update now again.")
            return
        }

        inBackground(invoke) {
            val release = fetchRelease()
            val installer = activity.packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            // Android rejects the session if the APK is some other app.
            params.setAppPackageName(activity.packageName)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }

            val sessionId = installer.createSession(params)
            var committed = false
            try {
                installer.openSession(sessionId).use { session ->
                    download(release, session, progress)
                    progress.send(stage("install"))
                    commit(invoke, session, sessionId, progress)
                    committed = true
                }
            } finally {
                if (!committed) installer.abandonSession(sessionId)
            }
        }
    }

    @Command
    fun saveSecret(invoke: Invoke) = inBackground(invoke) {
        val args = invoke.parseArgs(SecretArgs::class.java)
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val sealed = cipher.iv + cipher.doFinal(args.value.toByteArray())
        val saved = secrets().edit().putString(args.name, Base64.encodeToString(sealed, Base64.NO_WRAP)).commit()
        check(saved) { "Android could not save the secret" }
        invoke.resolve()
    }

    @Command
    fun readSecret(invoke: Invoke) = inBackground(invoke) {
        val result = JSObject()
        secrets().getString(invoke.parseArgs(SecretName::class.java).name, null)?.let { stored ->
            // A backup restored onto another phone has the text but not the key.
            // Treat that as "nothing saved" so it can simply be entered again.
            runCatching {
                val sealed = Base64.decode(stored, Base64.NO_WRAP)
                val cipher = Cipher.getInstance(CIPHER)
                cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, sealed, 0, IV_BYTES))
                result.put("value", String(cipher.doFinal(sealed, IV_BYTES, sealed.size - IV_BYTES)))
            }
        }
        invoke.resolve(result)
    }

    @Command
    fun removeSecret(invoke: Invoke) = inBackground(invoke) {
        val name = invoke.parseArgs(SecretName::class.java).name
        check(secrets().edit().remove(name).commit()) { "Android could not remove the secret" }
        invoke.resolve()
    }

    private fun secrets() = activity.getSharedPreferences(SECRETS_FILE, Context.MODE_PRIVATE)

    private fun secretKey(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build()
        )
        return generator.generateKey()
    }

    private fun inBackground(invoke: Invoke, work: () -> Unit) {
        Thread {
            try {
                work()
            } catch (error: Exception) {
                invoke.reject(error.message ?: error.javaClass.simpleName)
            }
        }.start()
    }

    private fun connect(url: String): HttpURLConnection {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 15_000
        connection.readTimeout = 30_000
        if (connection.responseCode != 200) {
            throw IllegalStateException("The update server answered ${connection.responseCode}")
        }
        return connection
    }

    private fun fetchRelease(): Release {
        val json = JSONObject(connect(MANIFEST_URL).inputStream.bufferedReader().use { it.readText() })
        val url = json.getString("url")
        check(url.startsWith("$RELEASES/download/")) { "The update points outside the CiraFlix releases" }
        return Release(json.getString("version"), json.optString("notes"), url, json.getString("sha256"))
    }

    private fun download(release: Release, session: PackageInstaller.Session, progress: Channel) {
        val connection = connect(release.url)
        val total = connection.contentLength.toLong()
        val digest = MessageDigest.getInstance("SHA-256")

        connection.inputStream.use { input ->
            session.openWrite("ciraflix.apk", 0, total).use { output ->
                val buffer = ByteArray(64 * 1024)
                var downloaded = 0L
                var reported = 0L
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    output.write(buffer, 0, read)
                    digest.update(buffer, 0, read)
                    downloaded += read
                    if (downloaded - reported >= 256 * 1024 || downloaded == total) {
                        reported = downloaded
                        progress.send(stage("download").put("downloaded", downloaded).put("total", total))
                    }
                }
                session.fsync(output)
            }
        }

        val actual = digest.digest().joinToString("") { "%02x".format(it) }
        check(actual.equals(release.sha256, ignoreCase = true)) { "The downloaded update is damaged" }
    }

    private fun commit(invoke: Invoke, session: PackageInstaller.Session, sessionId: Int, progress: Channel) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                    PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                        progress.send(stage("confirm"))
                        @Suppress("DEPRECATION")
                        val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                        confirm?.let { activity.startActivity(it) }
                    }
                    PackageInstaller.STATUS_SUCCESS -> {
                        activity.unregisterReceiver(this)
                        invoke.resolve()
                    }
                    else -> {
                        activity.unregisterReceiver(this)
                        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
                        invoke.reject(message ?: "Android did not install the update")
                    }
                }
            }
        }
        ContextCompat.registerReceiver(
            activity, receiver, IntentFilter(STATUS_ACTION), ContextCompat.RECEIVER_NOT_EXPORTED
        )

        // The installer adds extras to this intent, so it has to be mutable.
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
        val status = PendingIntent.getBroadcast(
            activity, sessionId, Intent(STATUS_ACTION).setPackage(activity.packageName), flags
        )
        session.commit(status.intentSender)
    }

    private fun stage(name: String): JSObject = JSObject().put("stage", name)

    private fun isNewer(candidate: String, installed: String): Boolean {
        fun parts(version: String) = version.split('.').map { it.toIntOrNull() ?: 0 }
        val a = parts(candidate)
        val b = parts(installed)
        for (i in 0 until maxOf(a.size, b.size)) {
            val difference = a.getOrElse(i) { 0 } - b.getOrElse(i) { 0 }
            if (difference != 0) return difference > 0
        }
        return false
    }
}
