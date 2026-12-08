package com.mrk.soka;

import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Cetak.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    // WebView Android mengabaikan window.print(); app.js memanggil Capacitor.Plugins.Cetak.cetak() sebagai gantinya.
    @CapacitorPlugin(name = "Cetak")
    public static class Cetak extends Plugin {
        @PluginMethod
        public void cetak(PluginCall call) {
            final String judul = call.getString("judul", "SoKa");
            getActivity().runOnUiThread(() -> {
                WebView wv = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(PRINT_SERVICE);
                PrintAttributes attr = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                pm.print(judul, wv.createPrintDocumentAdapter(judul), attr);
                call.resolve();
            });
        }
    }
}
