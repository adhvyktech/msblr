package in.msblr.edirectory;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SmsConsentPlugin.class); // one-tap OTP autofill (SMS User Consent API)
        super.onCreate(savedInstanceState);
        // Edge-to-edge and insets are handled by Capacitor's SystemBars (insetsHandling: 'css') — see capacitor.config.ts.
    }

    @Override
    public void onStart() {
        super.onStart();
        // Tells the web app whether Firebase (google-services.json) was bundled, so push registration
        // is only attempted when it cannot crash. Safe to re-add on every start.
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new Object() {
                @JavascriptInterface
                public boolean pushAvailable() {
                    return getResources().getIdentifier("google_app_id", "string", getPackageName()) != 0;
                }
            }, "MSBLRNative");
        }
    }
}
