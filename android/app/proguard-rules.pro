# MastiLoop release R8 / ProGuard rules
-keepattributes *Annotation*,EnclosingMethod,InnerClasses,Signature

# Keep Capacitor core & WebView JS bridge contracts
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep MastiLoop native entry points & call notification handlers
-keep class app.mastiloop.social.MainActivity { *; }
-keep class app.mastiloop.social.MastiLoopCallService { *; }
-keep class app.mastiloop.social.MastiLoopCallActionReceiver { *; }

# Keep Firebase Messaging & Play Services reflection metadata
-keep class com.google.firebase.messaging.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# Strip verbose and debug Android logs from release builds
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}

# Preserve anonymized crash line numbers for Play Console symbolicated reports
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
