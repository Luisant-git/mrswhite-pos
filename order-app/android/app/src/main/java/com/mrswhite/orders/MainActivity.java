package com.mrswhite.orders;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.setStatusBarColor(Color.parseColor("#1B2358"));
        }

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);

        webView.addJavascriptInterface(new PdfBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    private byte[] decodePdfBase64(String base64Data) {
        String cleanBase64 = base64Data == null ? "" : base64Data;
        if (cleanBase64.contains(",")) {
            cleanBase64 = cleanBase64.substring(cleanBase64.indexOf(",") + 1);
        }
        return Base64.decode(cleanBase64, Base64.DEFAULT);
    }

    private String sanitizeFileName(String fileName) {
        if (fileName == null || fileName.trim().isEmpty()) {
            return "OrderCopy.pdf";
        }
        String safe = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        return safe.toLowerCase().endsWith(".pdf") ? safe : safe + ".pdf";
    }

    private class PdfBridge {
        @JavascriptInterface
        public boolean isAndroid() {
            return true;
        }

        @JavascriptInterface
        public void savePdf(String base64Data, String fileName) {
            try {
                byte[] pdfBytes = decodePdfBase64(base64Data);
                String safeName = sanitizeFileName(fileName);

                Uri savedUri = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MrsWhiteOrders");

                    savedUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (savedUri != null) {
                        try (OutputStream out = getContentResolver().openOutputStream(savedUri)) {
                            if (out != null) {
                                out.write(pdfBytes);
                                out.flush();
                            }
                        }
                    }
                } else {
                    File shareDir = new File(getCacheDir(), "shared");
                    if (!shareDir.exists()) shareDir.mkdirs();
                    File outFile = new File(shareDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(pdfBytes);
                        fos.flush();
                    }
                    savedUri = Uri.parse("content://" + PdfShareProvider.AUTHORITY + "/" + Uri.encode(safeName));
                }

                final Uri openUri = savedUri;
                final String msgName = safeName;
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this, "PDF saved to Downloads: " + msgName, Toast.LENGTH_LONG).show();
                    if (openUri != null) {
                        try {
                            Intent intent = new Intent(Intent.ACTION_VIEW);
                            intent.setDataAndType(openUri, "application/pdf");
                            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(intent);
                        } catch (Exception ignored) {
                            // No PDF viewer installed; file is still saved in Downloads
                        }
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "PDF save failed: " + e.getMessage(), Toast.LENGTH_LONG).show()
                );
            }
        }

        @JavascriptInterface
        public void sharePdf(String base64Data, String fileName, String shareText) {
            try {
                byte[] pdfBytes = decodePdfBase64(base64Data);
                String safeName = sanitizeFileName(fileName);

                File shareDir = new File(getCacheDir(), "shared");
                if (!shareDir.exists()) {
                    shareDir.mkdirs();
                }
                File outFile = new File(shareDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(pdfBytes);
                    fos.flush();
                }

                Uri contentUri = Uri.parse("content://" + PdfShareProvider.AUTHORITY + "/" + Uri.encode(safeName));
                String textBody = (shareText == null || shareText.trim().isEmpty()) ? safeName : shareText;

                runOnUiThread(() -> {
                    try {
                        Intent shareIntent = new Intent(Intent.ACTION_SEND);
                        shareIntent.setType("application/pdf");
                        shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                        shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                        shareIntent.putExtra(Intent.EXTRA_TEXT, textBody);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN) {
                            shareIntent.setClipData(ClipData.newRawUri(safeName, contentUri));
                        }
                        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                        Intent chooser = Intent.createChooser(shareIntent, "Share PDF via");
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(chooser);
                    } catch (Exception ex) {
                        Toast.makeText(MainActivity.this, "Unable to open share sheet: " + ex.getMessage(), Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "Share failed: " + e.getMessage(), Toast.LENGTH_LONG).show()
                );
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
