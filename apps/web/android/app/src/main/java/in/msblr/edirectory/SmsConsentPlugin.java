package in.msblr.edirectory;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.phone.SmsRetriever;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Status;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * One-tap OTP autofill via Google's SMS User Consent API: when the login SMS arrives, Android asks the member
 * "Allow MSBLR to read this message?"; on Allow the 6-digit code is passed to the web app. No SMS permission needed.
 * JS: SmsConsent.start({}, (res) => res.code) / SmsConsent.stop()
 */
@CapacitorPlugin(name = "SmsConsent")
public class SmsConsentPlugin extends Plugin {

    private static final Pattern CODE = Pattern.compile("(?<!\\d)(\\d{6})(?!\\d)");
    private BroadcastReceiver receiver;
    private PluginCall pending;

    @PluginMethod(returnType = PluginMethod.RETURN_CALLBACK)
    public void start(PluginCall call) {
        stopListening();
        call.setKeepAlive(true);
        pending = call;
        SmsRetriever.getClient(getContext()).startSmsUserConsent(null);
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (!SmsRetriever.SMS_RETRIEVED_ACTION.equals(intent.getAction())) return;
                Bundle extras = intent.getExtras();
                if (extras == null) return;
                Status status = (Status) extras.get(SmsRetriever.EXTRA_STATUS);
                if (status == null || status.getStatusCode() != CommonStatusCodes.SUCCESS) return;
                Intent consent = extras.getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT);
                if (consent != null && pending != null) {
                    try {
                        startActivityForResult(pending, consent, "onConsent");
                    } catch (Exception ignored) {
                        // activity not available (app in background) — the member can still type the code
                    }
                }
            }
        };
        ContextCompat.registerReceiver(getContext(), receiver, new IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION),
                SmsRetriever.SEND_PERMISSION, null, ContextCompat.RECEIVER_EXPORTED);
    }

    @ActivityCallback
    private void onConsent(PluginCall call, ActivityResult result) {
        if (call != null && result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            String message = result.getData().getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE);
            Matcher m = CODE.matcher(message == null ? "" : message);
            if (m.find()) {
                JSObject res = new JSObject();
                res.put("code", m.group(1));
                call.resolve(res);
            }
        }
        stopListening();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopListening();
        call.resolve();
    }

    private void stopListening() {
        if (receiver != null) {
            try {
                getContext().unregisterReceiver(receiver);
            } catch (Exception ignored) {
                // already unregistered
            }
            receiver = null;
        }
        if (pending != null) {
            pending.release(bridge);
            pending = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopListening();
    }
}
