package com.uniride.partner

import android.content.Intent
import android.os.Build
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager

class DriverLocationPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
        listOf(DriverLocationModule(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}

class DriverLocationModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
    override fun getName() = "DriverLocation"

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Double) {}

    @ReactMethod
    fun start(promise: Promise) {
        val intent = Intent(context, DriverLocationService::class.java)
        try {
            DriverLocationService.onLocation = { location ->
                if (context.hasActiveReactInstance()) {
                    context.emitDeviceEvent("DriverLocationFix", Arguments.createMap().apply {
                        putDouble("latitude", location.latitude)
                        putDouble("longitude", location.longitude)
                        putDouble("timestamp", location.time.toDouble())
                        if (location.hasAccuracy()) putDouble("accuracy", location.accuracy.toDouble())
                    })
                }
            }
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent)
            else context.startService(intent)
            promise.resolve(true)
        } catch (error: RuntimeException) {
            DriverLocationService.onLocation = null
            promise.reject("LOCATION_START", "Location service unavailable")
        }
    }

    @ReactMethod
    fun stop() {
        DriverLocationService.onLocation = null
        context.stopService(Intent(context, DriverLocationService::class.java))
    }

    override fun invalidate() {
        stop()
        super.invalidate()
    }
}
