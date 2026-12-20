package com.emissioncontrol.caydan;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.widget.Toast;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Thin shell: one fullscreen WebView showing the bundled web UI (index.html + sim.js from assets). */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.BLACK));

        showLastExit();

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage (settings)
        s.setAllowFileAccess(true);            // file:///android_asset
        s.setAllowFileAccessFromFileURLs(true); // the page reads its sound files (sfx/) from the same assets
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            // The page's render process died (out of memory, GPU reset). Unhandled, Android kills the whole app: reload the game instead.
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                boolean crashed = detail.didCrash();
                ((ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                web = null;
                Toast.makeText(MainActivity.this, crashed ? "Display crashed, reloading" : "Out of memory, reloading", Toast.LENGTH_LONG).show();
                recreate();
                return true;
            }
        });
        setContentView(web);

        if (b == null || web.restoreState(b) == null) web.loadUrl("file:///android_asset/index.html");
    }

    /** Crash diagnostic: on launch, show why the previous session ended (Android 11+), once per exit. */
    private void showLastExit() {
        if (android.os.Build.VERSION.SDK_INT < 30) return;
        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            java.util.List<ApplicationExitInfo> l = am.getHistoricalProcessExitReasons(null, 0, 1);
            if (l.isEmpty()) return;
            ApplicationExitInfo e = l.get(0);
            SharedPreferences sp = getSharedPreferences("diag", MODE_PRIVATE);
            if (e.getTimestamp() <= sp.getLong("seen", 0)) return;
            sp.edit().putLong("seen", e.getTimestamp()).apply();
            String[] names = {"?", "EXIT_SELF", "SIGNALED", "LOW_MEMORY", "CRASH", "CRASH_NATIVE", "ANR", "INITIALIZATION_FAILURE", "PERMISSION_CHANGE", "EXCESSIVE_RESOURCE_USAGE", "USER_REQUESTED", "USER_STOPPED", "DEPENDENCY_DIED", "OTHER", "FREEZER", "PACKAGE_STATE_CHANGE", "PACKAGE_UPDATED"};
            int r = e.getReason();
            String msg = "Last exit: " + (r >= 0 && r < names.length ? names[r] : "reason " + r) + ", status " + e.getStatus()
                + ", rss " + (e.getRss() / 1024) + " MB, " + e.getDescription();
            Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
        } catch (Throwable t) { /* diagnostic only */ }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() { super.onPause(); if (web != null) web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); if (web != null) web.onResume(); }

    /** Back never closes the game by accident: send the app to the background instead. */
    @Override
    public void onBackPressed() { moveTaskToBack(true); }
}
