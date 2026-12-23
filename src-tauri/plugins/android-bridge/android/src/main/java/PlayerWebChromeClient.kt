package com.ciraflix.bridge

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Dialog
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.*
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import java.io.ByteArrayInputStream
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * What the embedded players need and Tauri's client does not provide: an answer
 * when they open a new window (VidRift refuses to play without one) and
 * fullscreen. Everything else is passed on to Tauri's client.
 */
class PlayerWebChromeClient(
    private val activity: Activity,
    private val tauri: WebChromeClient,
) : WebChromeClient() {

    private var fullscreenView: View? = null
    private var fullscreenDone: CustomViewCallback? = null
    private var orientationBefore = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED

    companion object {
        /** The "Block ads" setting. */
        @Volatile
        var blockAds = true

        @SuppressLint("SetJavaScriptEnabled")
        fun install(activity: Activity, webView: WebView) {
            val current = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) webView.webChromeClient else null
            if (current is PlayerWebChromeClient) return
            webView.settings.setSupportMultipleWindows(true)
            webView.settings.javaScriptCanOpenWindowsAutomatically = true
            webView.webChromeClient = PlayerWebChromeClient(activity, current ?: WebChromeClient())
        }
    }

    /** Satisfies the player's pop-up check with a window that is never shown and loads nothing. */
    private fun discard(resultMsg: Message): Boolean {
        val sink = WebView(activity)
        sink.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
        }
        (resultMsg.obj as WebView.WebViewTransport).webView = sink
        resultMsg.sendToTarget()
        Handler(Looper.getMainLooper()).postDelayed({ sink.destroy() }, 1000)
        return true
    }

    /**
     * With the blocker off, a pop-up gets a plain WebView of its own: no Tauri
     * bridge, web pages only, and nothing on screen until it loads a real page,
     * so the players' blank test window never flashes.
     */
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
        if (blockAds) return discard(resultMsg)
        val popup = WebView(activity)
        popup.settings.javaScriptEnabled = true
        popup.settings.domStorageEnabled = true

        val dialog = Dialog(activity, android.R.style.Theme_Black_NoTitleBar)
        val close = Button(activity).apply {
            text = "Close"
            setOnClickListener { dialog.dismiss() }
        }
        val content = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
            addView(close, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.END })
            addView(popup, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        }
        dialog.setContentView(content)
        dialog.setOnDismissListener {
            content.removeView(popup)
            popup.destroy()
        }

        popup.webViewClient = object : WebViewClient() {
            // Anything but a web page (intent:, market:, tel: ...) is dropped.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                request.url.scheme != "https" && request.url.scheme != "http"

            override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                if (url.startsWith("http") && !dialog.isShowing && !activity.isFinishing) dialog.show()
            }
        }
        popup.webChromeClient = object : WebChromeClient() {
            override fun onCloseWindow(window: WebView) {
                // A window that never appeared has no dismiss event to clean it up.
                if (dialog.isShowing) dialog.dismiss() else window.destroy()
            }
        }

        (resultMsg.obj as WebView.WebViewTransport).webView = popup
        resultMsg.sendToTarget()
        return true
    }

    override fun onShowCustomView(view: View, callback: CustomViewCallback) {
        if (fullscreenView != null) {
            callback.onCustomViewHidden()
            return
        }
        fullscreenView = view
        fullscreenDone = callback
        view.setBackgroundColor(Color.BLACK)
        (activity.window.decorView as ViewGroup).addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        orientationBefore = activity.requestedOrientation
        activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        WindowCompat.getInsetsController(activity.window, view).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onHideCustomView() {
        val view = fullscreenView ?: return
        WindowCompat.getInsetsController(activity.window, view).show(WindowInsetsCompat.Type.systemBars())
        (activity.window.decorView as ViewGroup).removeView(view)
        activity.requestedOrientation = orientationBefore
        fullscreenView = null
        fullscreenDone?.onCustomViewHidden()
        fullscreenDone = null
    }

    override fun onPermissionRequest(request: PermissionRequest) = tauri.onPermissionRequest(request)

    override fun onJsAlert(view: WebView, url: String, message: String, result: JsResult): Boolean =
        tauri.onJsAlert(view, url, message, result)

    override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean =
        tauri.onJsConfirm(view, url, message, result)

    override fun onJsPrompt(view: WebView, url: String, message: String, defaultValue: String, result: JsPromptResult): Boolean =
        tauri.onJsPrompt(view, url, message, defaultValue, result)

    override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) =
        tauri.onGeolocationPermissionsShowPrompt(origin, callback)

    override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean =
        tauri.onShowFileChooser(view, callback, params)

    override fun onConsoleMessage(message: ConsoleMessage): Boolean = tauri.onConsoleMessage(message)

    override fun onReceivedTitle(view: WebView, title: String) = tauri.onReceivedTitle(view, title)

    override fun getDefaultVideoPoster(): Bitmap? = tauri.defaultVideoPoster
}
