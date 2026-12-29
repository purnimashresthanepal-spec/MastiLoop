package app.mastiloop.social;

import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.lang.ref.WeakReference;

/**
 * Initializes native call notification channels on startup and forwards
 * Answer / Join / Decline / Chat / Room notification taps directly to MastiLoop's React app.
 */
public class MainActivity extends BridgeActivity {

    private static WeakReference<MainActivity> activeInstanceRef = new WeakReference<>(null);
    private String pendingDispatchScript = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstanceRef = new WeakReference<>(this);
        MastiLoopCallService.ensureNotificationChannels(this);

        // Wake the screen when launched from a full-screen incoming call notification
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }

        hardenWebView();
        handleNotificationIntent(getIntent());
    }

    private void hardenWebView() {
        boolean isDebuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(isDebuggable);
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        WebSettings settings = webView.getSettings();
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Keep content:// access enabled for Android photo/video picker uploads
        settings.setAllowContentAccess(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        activeInstanceRef = new WeakReference<>(this);
        flushPendingScript();
    }

    @Override
    public void onDestroy() {
        MainActivity current = activeInstanceRef.get();
        if (current == this) {
            activeInstanceRef.clear();
        }
        super.onDestroy();
    }

    public static void dispatchDeclineToWeb(String callId, String channelId) {
        MainActivity activity = activeInstanceRef.get();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            try {
                JSONObject detail = new JSONObject();
                detail.put("action", "decline");
                detail.put("callId", callId != null ? callId : "");
                detail.put("channelId", channelId != null ? channelId : "");
                String js = "window.dispatchEvent(new CustomEvent('mastiloop:native-call-action', { detail: "
                        + detail.toString() + " }));";
                activity.evalOnWebView(js);
            } catch (Exception ignored) {
            }
        });
    }

    private void handleNotificationIntent(Intent intent) {
        if (intent == null) return;

        int notifId = intent.getIntExtra(MastiLoopCallService.EXTRA_NOTIFICATION_ID, -1);
        if (notifId > 0) {
            NotificationManager manager =
                    (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(notifId);
            }
        }

        String callAction = intent.getStringExtra(MastiLoopCallService.EXTRA_CALL_ACTION);
        if (callAction != null && !callAction.isEmpty()) {
            String callId = intent.getStringExtra(MastiLoopCallService.EXTRA_CALL_ID);
            String channelId = intent.getStringExtra(MastiLoopCallService.EXTRA_CHANNEL_ID);
            try {
                JSONObject detail = new JSONObject();
                detail.put("action", callAction);
                detail.put("callId", callId != null ? callId : "");
                detail.put("channelId", channelId != null ? channelId : "");
                queueScript("window.dispatchEvent(new CustomEvent('mastiloop:native-call-action', { detail: "
                        + detail.toString() + " }));");
            } catch (Exception ignored) {
            }
            return;
        }

        String conversationId = intent.getStringExtra(MastiLoopCallService.EXTRA_CONVERSATION_ID);
        if (conversationId != null && !conversationId.isEmpty()) {
            try {
                JSONObject detail = new JSONObject();
                detail.put("conversationId", conversationId);
                queueScript("window.dispatchEvent(new CustomEvent('mastiloop:open-conversation', { detail: "
                        + detail.toString() + " }));");
            } catch (Exception ignored) {
            }
            return;
        }

        String openUrl = intent.getStringExtra(MastiLoopCallService.EXTRA_OPEN_URL);
        if (openUrl != null && openUrl.startsWith("/") && !openUrl.startsWith("//") && openUrl.length() <= 180) {
            try {
                JSONObject detail = new JSONObject();
                detail.put("url", openUrl);
                queueScript("window.dispatchEvent(new CustomEvent('mastiloop:native-open-url', { detail: "
                        + detail.toString() + " }));");
            } catch (Exception ignored) {
            }
        }
    }

    private void queueScript(String script) {
        pendingDispatchScript = script;
        flushPendingScript();
    }

    private void flushPendingScript() {
        if (pendingDispatchScript == null) return;
        String script = pendingDispatchScript;
        if (evalOnWebView(script)) {
            pendingDispatchScript = null;
        }
    }

    private boolean evalOnWebView(String script) {
        if (getBridge() == null) return false;
        WebView webView = getBridge().getWebView();
        if (webView == null) return false;
        webView.postDelayed(() -> webView.evaluateJavascript(script, null), 250);
        return true;
    }
}
