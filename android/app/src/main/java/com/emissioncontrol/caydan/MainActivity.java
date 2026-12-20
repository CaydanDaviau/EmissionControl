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

    /** Crash diagnostic: on launch, a dialog lists how the last sessions ended (Android 11+) and the memory warnings Android sent before that. Shown once per new exit. */
    private void showLastExit() {
        if (android.os.Build.VERSION.SDK_INT < 30) return;
        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            java.util.List<ApplicationExitInfo> l = am.getHistoricalProcessExitReasons(null, 0, 3);
            if (l.isEmpty()) return;
            SharedPreferences sp = getSharedPreferences("diag", MODE_PRIVATE);
            if (l.get(0).getTimestamp() <= sp.getLong("seen", 0)) return;
            sp.edit().putLong("seen", l.get(0).getTimestamp()).apply();
            String[] names = {"?", "EXIT_SELF", "SIGNALED", "LOW_MEMORY", "CRASH", "CRASH_NATIVE", "ANR", "INITIALIZATION_FAILURE", "PERMISSION_CHANGE", "EXCESSIVE_RESOURCE_USAGE", "USER_REQUESTED", "USER_STOPPED", "DEPENDENCY_DIED", "OTHER", "FREEZER", "PACKAGE_STATE_CHANGE", "PACKAGE_UPDATED"};
            StringBuilder sb = new StringBuilder();
            for (ApplicationExitInfo e : l) {
                int r = e.getReason();
                sb.append(r >= 0 && r < names.length ? names[r] : "reason " + r).append(" | status ").append(e.getStatus())
                  .append(" | importance ").append(e.getImportance()).append(" | rss ").append(e.getRss() / 1024).append(" MB, pss ").append(e.getPss() / 1024).append(" MB | ")
                  .append((System.currentTimeMillis() - e.getTimestamp()) / 60000).append(" min ago\n").append(e.getDescription()).append("\n\n");
            }
            sb.append("Memory warnings before: ").append(sp.getString("trim", "none"));
            new android.app.AlertDialog.Builder(this).setTitle("How the last sessions ended").setMessage(sb.toString()).setPositiveButton("OK", null).show();
        } catch (Throwable t) { /* diagnostic only */ }
    }

    /** Remember the last memory warnings Android sent (level, time, whether the game was in the foreground) for the next launch's report. */
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        try {
            SharedPreferences sp = getSharedPreferences("diag", MODE_PRIVATE);
            String old = sp.getString("trim", "");
            String line = "level " + level + " at " + new java.text.SimpleDateFormat("HH:mm:ss").format(new java.util.Date());
            String[] p = old.equals("none") || old.isEmpty() ? new String[0] : old.split("; ");
            StringBuilder sb = new StringBuilder();
            for (int i = Math.max(0, p.length - 4); i < p.length; i++) sb.append(p[i]).append("; ");
            sp.edit().putString("trim", sb.append(line).toString()).apply();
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
