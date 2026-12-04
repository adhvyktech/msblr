package in.msblr.edirectory;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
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
