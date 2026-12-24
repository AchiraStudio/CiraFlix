package com.ciraflix.bridge

import android.app.Activity
import android.os.Bundle

/**
 * Where the sign-in page's "Return to CiraFlix" link lands. It brings the app
 * forward and steps out of the way, and reads nothing from the link.
 */
class ReturnActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it) }
        finish()
    }
}
