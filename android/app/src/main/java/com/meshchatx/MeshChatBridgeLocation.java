// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.Looper;
import android.webkit.WebView;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/**
 * JS bridge location permission and fix methods.
 */
final class MeshChatBridgeLocation {
    private final MainActivity activity;

    MeshChatBridgeLocation(MainActivity activity) {
        this.activity = activity;
    }

    private Context appContext() {
        return MeshChatBridgeSupport.appContext(activity);
    }

    boolean isLocationPermissionGranted() {
        Context context = appContext();
        return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    void requestLocationPermission() {
        activity.runOnUiThread(
            () ->
                ActivityCompat.requestPermissions(
                    activity,
                    new String[] {
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                    },
                    MeshChatPermissionController.BRIDGE_LOCATION_PERMISSION_REQUEST_CODE
                )
        );
    }

    @SuppressLint("MissingPermission")
    String getLastKnownLocation() {
        if (!isLocationPermissionGranted()) {
            return null;
        }
        try {
            LocationManager manager =
                (LocationManager) appContext().getSystemService(Context.LOCATION_SERVICE);
            if (manager == null) {
                return null;
            }
            Location best = null;
            String[] providers = {
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER,
                LocationManager.PASSIVE_PROVIDER,
            };
            for (String provider : providers) {
                try {
                    Location location = manager.getLastKnownLocation(provider);
                    if (location != null && (best == null || location.getTime() > best.getTime())) {
                        best = location;
                    }
                } catch (RuntimeException ignored) {
                }
            }
            return best == null ? null : locationToJson(best);
        } catch (RuntimeException e) {
            return null;
        }
    }

    @SuppressLint("MissingPermission")
    void requestFreshLocation() {
        if (!isLocationPermissionGranted()) {
            dispatchLocationError("permission_denied");
            return;
        }
        activity.runOnUiThread(
            () -> {
                try {
                    LocationManager manager =
                        (LocationManager) appContext().getSystemService(Context.LOCATION_SERVICE);
                    if (manager == null) {
                        dispatchLocationError("unavailable");
                        return;
                    }
                    boolean hasGps = manager.isProviderEnabled(LocationManager.GPS_PROVIDER);
                    boolean hasNetwork = manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
                    if (!hasGps && !hasNetwork) {
                        dispatchLocationError("location_disabled");
                        return;
                    }
                    String provider = hasGps ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        manager.getCurrentLocation(
                            provider, null, activity.getMainExecutor(), this::dispatchLocationResult
                        );
                    } else {
                        manager.requestSingleUpdate(
                            provider, this::dispatchLocationResult, Looper.getMainLooper()
                        );
                    }
                } catch (RuntimeException e) {
                    dispatchLocationError("unavailable");
                }
            }
        );
    }

    private static String locationToJson(Location location) {
        try {
            JSONObject o = new JSONObject();
            o.put("latitude", location.getLatitude());
            o.put("longitude", location.getLongitude());
            o.put("altitude", location.hasAltitude() ? location.getAltitude() : 0);
            o.put("accuracy", location.hasAccuracy() ? location.getAccuracy() : 0);
            o.put("speed", location.hasSpeed() ? location.getSpeed() : 0);
            o.put("bearing", location.hasBearing() ? location.getBearing() : 0);
            o.put("time", location.getTime());
            return o.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private void dispatchLocationResult(Location location) {
        String detail = location == null ? null : locationToJson(location);
        if (detail == null) {
            dispatchLocationError("unavailable");
            return;
        }
        dispatchLocationScript("{detail:" + detail + "}");
    }

    private void dispatchLocationError(String code) {
        dispatchLocationScript("{detail:{error:" + JSONObject.quote(code) + "}}");
    }

    private void dispatchLocationScript(String detailLiteral) {
        WebView view = activity.webView;
        if (view == null) {
            return;
        }
        activity.runOnUiThread(
            () ->
                view.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('meshchatx-android-location',"
                        + detailLiteral
                        + "));",
                    null
                )
        );
    }
}
