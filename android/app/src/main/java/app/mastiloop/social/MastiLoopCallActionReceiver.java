package app.mastiloop.social;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Handles tapping Decline directly from the native incoming-call notification pop-up.
 * Immediately stops ringing and clears the notification without launching the full UI.
 */
public class MastiLoopCallActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        if (!MastiLoopCallService.ACTION_DECLINE_CALL.equals(intent.getAction())) {
            return;
        }

        String callId = intent.getStringExtra(MastiLoopCallService.EXTRA_CALL_ID);
        int notifId = intent.getIntExtra(
                MastiLoopCallService.EXTRA_NOTIFICATION_ID,
                MastiLoopCallService.computeCallNotificationId(callId)
        );

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(notifId);
        }

        // If the WebView app is already alive in memory, also notify JS to mark the call declined
        MainActivity.dispatchDeclineToWeb(callId, intent.getStringExtra(MastiLoopCallService.EXTRA_CHANNEL_ID));
    }
}
