package app.mastiloop.social;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.graphics.drawable.IconCompat;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.util.Locale;
import java.util.Map;

/**
 * Receives high-priority FCM data messages even when MastiLoop is completely closed.
 * Displays native Android CallStyle incoming call pop-ups (red Decline / green Answer)
 * with the phone's own default ringtone via a dedicated RINGTONE notification channel.
 */
public class MastiLoopCallService extends MessagingService {

    private static final String TAG = "MastiLoopCallService";

    public static final String CHANNEL_CALLS_ID = "mastiloop_incoming_calls_v1";
    public static final String CHANNEL_MESSAGES_ID = "mastiloop_messages_v1";

    public static final String ACTION_ANSWER_CALL = "app.mastiloop.social.ACTION_ANSWER_CALL";
    public static final String ACTION_DECLINE_CALL = "app.mastiloop.social.ACTION_DECLINE_CALL";

    public static final String EXTRA_CALL_ID = "callId";
    public static final String EXTRA_CHANNEL_ID = "channelId";
    public static final String EXTRA_CALL_ACTION = "callAction";
    public static final String EXTRA_CONVERSATION_ID = "conversationId";
    public static final String EXTRA_OPEN_URL = "openUrl";
    public static final String EXTRA_NOTIFICATION_ID = "notificationId";

    private static final long[] CALL_VIBRATE_PATTERN = new long[]{0, 900, 400, 900, 400, 900};
    private static final long CALL_RING_TIMEOUT_MS = 35_000L;
    private static final int MAX_AVATAR_BYTES = 512 * 1024;
    private static final int MAX_AVATAR_DIMENSION = 4096;
    private static final int MAX_TEXT_LENGTH = 240;

    public static int computeCallNotificationId(@Nullable String callId) {
        if (callId == null || callId.trim().isEmpty()) {
            return 41001;
        }
        return 41000 + Math.abs(callId.hashCode() % 10000);
    }

    public static void ensureNotificationChannels(@NonNull Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        // 1) Incoming calls channel: IMPORTANCE_HIGH + device's native default ringtone
        if (manager.getNotificationChannel(CHANNEL_CALLS_ID) == null) {
            NotificationChannel callChannel = new NotificationChannel(
                    CHANNEL_CALLS_ID,
                    "Incoming calls",
                    NotificationManager.IMPORTANCE_HIGH
            );
            callChannel.setDescription("Incoming voice and video call pop-ups with your phone ringtone.");
            Uri defaultRingtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (defaultRingtoneUri == null) {
                defaultRingtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            callChannel.setSound(defaultRingtoneUri, audioAttrs);
            callChannel.enableVibration(true);
            callChannel.setVibrationPattern(CALL_VIBRATE_PATTERN);
            callChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            callChannel.setBypassDnd(true);
            manager.createNotificationChannel(callChannel);
        }

        // 2) Messages & room updates channel
        if (manager.getNotificationChannel(CHANNEL_MESSAGES_ID) == null) {
            NotificationChannel msgChannel = new NotificationChannel(
                    CHANNEL_MESSAGES_ID,
                    "Messages & room invites",
                    NotificationManager.IMPORTANCE_HIGH
            );
            msgChannel.setDescription("Chat messages, replies, and hangout alerts.");
            msgChannel.enableVibration(true);
            msgChannel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            manager.createNotificationChannel(msgChannel);
        }
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        ensureNotificationChannels(this);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        ensureNotificationChannels(this);
        Map<String, String> data = remoteMessage.getData();
        String type = data.get("type");
        if (type != null) {
            type = type.trim().toLowerCase();
        }

        if ("incoming-call".equals(type)) {
            showIncomingCallNotification(data);
            // Also notify Capacitor JS if the app is currently open in the foreground
            super.onMessageReceived(remoteMessage);
            return;
        }

        if ("call-cancelled".equals(type)) {
            handleCallCancelled(data);
            super.onMessageReceived(remoteMessage);
            return;
        }

        if ("chat-message".equals(type)) {
            showChatMessageNotification(data);
            super.onMessageReceived(remoteMessage);
            return;
        }

        if ("activity".equals(type)) {
            showActivityNotification(data);
            super.onMessageReceived(remoteMessage);
            return;
        }

        super.onMessageReceived(remoteMessage);
    }

    private void showIncomingCallNotification(@NonNull Map<String, String> data) {
        NotificationManager manager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        String callId = safeValue(data.get("callId"), "");
        String channelId = safeValue(data.get("channelId"), "");
        String mode = "video".equalsIgnoreCase(data.get("mode")) ? "video" : "voice";
        String callerName = safeValue(data.get("callerName"), "Someone");
        String callerPhotoUrl = safeValue(data.get("callerPhotoURL"), "");
        boolean isRoomInvite = channelId.startsWith("room:");

        int notifId = computeCallNotificationId(callId.isEmpty() ? channelId : callId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        // Full-screen / tap-body intent -> opens MastiLoop right on the incoming call
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(EXTRA_CALL_ACTION, "open");
        openIntent.putExtra(EXTRA_CALL_ID, callId);
        openIntent.putExtra(EXTRA_CHANNEL_ID, channelId);
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, notifId + 1, openIntent, flags);

        // Answer / Join button -> cancels ringing & launches MainActivity with callAction=answer
        Intent answerIntent = new Intent(this, MainActivity.class);
        answerIntent.setAction(ACTION_ANSWER_CALL);
        answerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        answerIntent.putExtra(EXTRA_CALL_ACTION, "answer");
        answerIntent.putExtra(EXTRA_CALL_ID, callId);
        answerIntent.putExtra(EXTRA_CHANNEL_ID, channelId);
        answerIntent.putExtra(EXTRA_NOTIFICATION_ID, notifId);
        PendingIntent answerPendingIntent = PendingIntent.getActivity(this, notifId + 2, answerIntent, flags);

        // Decline button -> cancels notification immediately via BroadcastReceiver
        Intent declineIntent = new Intent(this, MastiLoopCallActionReceiver.class);
        declineIntent.setAction(ACTION_DECLINE_CALL);
        declineIntent.putExtra(EXTRA_CALL_ID, callId);
        declineIntent.putExtra(EXTRA_CHANNEL_ID, channelId);
        declineIntent.putExtra(EXTRA_NOTIFICATION_ID, notifId);
        PendingIntent declinePendingIntent = PendingIntent.getBroadcast(this, notifId + 3, declineIntent, flags);

        Bitmap circularAvatar = fetchCircularAvatar(callerPhotoUrl);
        Person.Builder callerBuilder = new Person.Builder()
                .setName(callerName)
                .setImportant(true);
        if (circularAvatar != null) {
            callerBuilder.setIcon(IconCompat.createWithBitmap(circularAvatar));
        }
        Person caller = callerBuilder.build();

        String subtitle = isRoomInvite
                ? "Room " + mode + " call invite"
                : "Incoming " + mode + " call";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_CALLS_ID)
                .setSmallIcon(R.mipmap.ic_launcher_round)
                .setContentTitle(callerName)
                .setContentText(subtitle)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setTimeoutAfter(CALL_RING_TIMEOUT_MS)
                .setContentIntent(openPendingIntent)
                .setFullScreenIntent(openPendingIntent, true)
                .setVibrate(CALL_VIBRATE_PATTERN)
                .setDefaults(0);

        if (circularAvatar != null) {
            builder.setLargeIcon(circularAvatar);
        }

        // Native WhatsApp-style red Decline / green Answer call style on Android 12+ (with safe fallback)
        if ("video".equals(mode)) {
            builder.setStyle(
                    NotificationCompat.CallStyle.forIncomingCall(caller, declinePendingIntent, answerPendingIntent)
                            .setIsVideo(true)
            );
        } else {
            builder.setStyle(
                    NotificationCompat.CallStyle.forIncomingCall(caller, declinePendingIntent, answerPendingIntent)
            );
        }

        Notification notification = builder.build();
        // FLAG_INSISTENT keeps the phone's own default ringtone looping until answered, declined, or timed out!
        notification.flags |= Notification.FLAG_INSISTENT;

        try {
            manager.notify(notifId, notification);
        } catch (SecurityException ex) {
            Log.w(TAG, "Notification permission missing for incoming call", ex);
        }
    }

    private void handleCallCancelled(@NonNull Map<String, String> data) {
        NotificationManager manager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        String callId = safeValue(data.get("callId"), "");
        String callerName = safeValue(data.get("callerName"), "Someone");
        String mode = "video".equalsIgnoreCase(data.get("mode")) ? "video" : "voice";
        String callerPhotoUrl = safeValue(data.get("callerPhotoURL"), "");

        int callNotifId = computeCallNotificationId(callId);
        manager.cancel(callNotifId);

        int missedId = callNotifId + 10000;
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(EXTRA_OPEN_URL, "/?tab=inbox");
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, missedId, openIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_MESSAGES_ID)
                .setSmallIcon(R.mipmap.ic_launcher_round)
                .setContentTitle(callerName)
                .setContentText("Missed " + mode + " call")
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
                .setAutoCancel(true)
                .setContentIntent(openPendingIntent);

        Bitmap circularAvatar = fetchCircularAvatar(callerPhotoUrl);
        if (circularAvatar != null) {
            builder.setLargeIcon(circularAvatar);
        }

        try {
            manager.notify(missedId, builder.build());
        } catch (SecurityException ex) {
            Log.w(TAG, "Notification permission missing for missed call", ex);
        }
    }

    private void showChatMessageNotification(@NonNull Map<String, String> data) {
        NotificationManager manager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        String conversationId = safeValue(data.get("conversationId"), "");
        String senderName = safeValue(data.get("senderName"), "New message");
        String body = safeValue(data.get("body"), "Sent you a message on MastiLoop");
        String senderPhotoUrl = safeValue(data.get("senderPhotoURL"), "");

        int notifId = 51000 + Math.abs(conversationId.hashCode() % 9000);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(EXTRA_CONVERSATION_ID, conversationId);
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, notifId, openIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_MESSAGES_ID)
                .setSmallIcon(R.mipmap.ic_launcher_round)
                .setContentTitle(senderName)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(openPendingIntent);

        Bitmap circularAvatar = fetchCircularAvatar(senderPhotoUrl);
        if (circularAvatar != null) {
            builder.setLargeIcon(circularAvatar);
        }

        try {
            manager.notify(notifId, builder.build());
        } catch (SecurityException ex) {
            Log.w(TAG, "Notification permission missing for chat message", ex);
        }
    }

    private void showActivityNotification(@NonNull Map<String, String> data) {
        NotificationManager manager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        String title = safeValue(data.get("title"), "MastiLoop");
        String body = safeValue(data.get("body"), "You have a new update on MastiLoop");
        String url = safeValue(data.get("url"), "/");
        String iconUrl = safeValue(data.get("icon"), "");
        String tag = safeValue(data.get("tag"), "mastiloop-activity");

        int notifId = 61000 + Math.abs(tag.hashCode() % 9000);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        String safeOpenUrl = (url.startsWith("/") && !url.startsWith("//") && url.length() <= 180) ? url : "/";
        openIntent.putExtra(EXTRA_OPEN_URL, safeOpenUrl);
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, notifId, openIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_MESSAGES_ID)
                .setSmallIcon(R.mipmap.ic_launcher_round)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(url.startsWith("/?tab=rooms") ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(openPendingIntent);

        Bitmap circularAvatar = fetchCircularAvatar(iconUrl);
        if (circularAvatar != null) {
            builder.setLargeIcon(circularAvatar);
        }

        try {
            manager.notify(notifId, builder.build());
        } catch (SecurityException ex) {
            Log.w(TAG, "Notification permission missing for activity", ex);
        }
    }

    private static String safeValue(@Nullable String value, @NonNull String fallback) {
        if (value == null) return fallback;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) return fallback;
        return trimmed.length() > MAX_TEXT_LENGTH ? trimmed.substring(0, MAX_TEXT_LENGTH) : trimmed;
    }

    private static boolean isAllowedPublicHttpsHost(@NonNull String rawUrl) {
        try {
            URI uri = new URI(rawUrl);
            String scheme = uri.getScheme();
            if (scheme == null || !"https".equalsIgnoreCase(scheme)) {
                return false;
            }
            int port = uri.getPort();
            if (port != -1 && port != 443) {
                return false;
            }
            if (uri.getRawUserInfo() != null) {
                return false;
            }
            String host = uri.getHost();
            if (host == null || host.isEmpty()) {
                return false;
            }
            String lowerHost = host.toLowerCase(Locale.ROOT);
            if ("localhost".equals(lowerHost)
                    || lowerHost.endsWith(".localhost")
                    || lowerHost.endsWith(".local")
                    || lowerHost.endsWith(".internal")) {
                return false;
            }
            // Reject raw IP literals (IPv4 or IPv6) to prevent SSRF to internal addresses
            if (lowerHost.contains(":") || lowerHost.matches("^\\d{1,3}(\\.\\d{1,3}){3}$")) {
                return false;
            }
            InetAddress[] addresses = InetAddress.getAllByName(host);
            if (addresses == null || addresses.length == 0) {
                return false;
            }
            for (InetAddress addr : addresses) {
                if (addr.isAnyLocalAddress()
                        || addr.isLoopbackAddress()
                        || addr.isLinkLocalAddress()
                        || addr.isSiteLocalAddress()
                        || addr.isMulticastAddress()) {
                    return false;
                }
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @Nullable
    private Bitmap fetchCircularAvatar(@Nullable String rawUrl) {
        if (rawUrl == null || !rawUrl.startsWith("https://") || rawUrl.length() > 512) {
            return null;
        }
        if (!isAllowedPublicHttpsHost(rawUrl)) {
            return null;
        }
        HttpURLConnection conn = null;
        InputStream in = null;
        try {
            URL url = new URL(rawUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(3000);
            conn.setReadTimeout(3000);
            conn.setInstanceFollowRedirects(false);
            conn.connect();
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                return null;
            }
            int contentLen = conn.getContentLength();
            if (contentLen > MAX_AVATAR_BYTES) {
                return null;
            }
            String contentType = conn.getContentType();
            if (contentType != null && !contentType.toLowerCase(Locale.ROOT).startsWith("image/")) {
                return null;
            }
            in = conn.getInputStream();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(chunk)) != -1) {
                total += read;
                if (total > MAX_AVATAR_BYTES) {
                    return null;
                }
                buffer.write(chunk, 0, read);
            }
            byte[] imageBytes = buffer.toByteArray();
            if (imageBytes.length == 0) {
                return null;
            }
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.length, bounds);
            if (bounds.outWidth <= 0
                    || bounds.outHeight <= 0
                    || bounds.outWidth > MAX_AVATAR_DIMENSION
                    || bounds.outHeight > MAX_AVATAR_DIMENSION) {
                return null;
            }
            int sampleSize = 1;
            int minDim = Math.min(bounds.outWidth, bounds.outHeight);
            while (minDim / (sampleSize * 2) >= 192) {
                sampleSize *= 2;
            }
            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            Bitmap raw = BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.length, decodeOpts);
            if (raw == null) return null;
            Bitmap circle = toCircleBitmap(raw);
            if (raw != circle) {
                raw.recycle();
            }
            return circle;
        } catch (Exception ignored) {
            return null;
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
            if (conn != null) conn.disconnect();
        }
    }

    private static Bitmap toCircleBitmap(@NonNull Bitmap source) {
        int size = Math.min(source.getWidth(), source.getHeight());
        int target = Math.min(size, 192);
        Bitmap output = Bitmap.createBitmap(target, target, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        float radius = target / 2f;
        canvas.drawCircle(radius, radius, radius, paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        int left = (source.getWidth() - size) / 2;
        int top = (source.getHeight() - size) / 2;
        Rect srcRect = new Rect(left, top, left + size, top + size);
        Rect dstRect = new Rect(0, 0, target, target);
        canvas.drawBitmap(source, srcRect, dstRect, paint);
        return output;
    }
}
