package com.uniride.partner

import android.Manifest
import android.app.*
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import androidx.core.app.NotificationCompat

class DriverLocationService : Service(), LocationListener {
    companion object {
        @Volatile var onLocation: ((Location) -> Unit)? = null
        private const val CHANNEL = "driver_location"
    }

    private val manager by lazy { requireNotNull(getSystemService(LocationManager::class.java)) }
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val label = getString(R.string.driver_location)
        if (Build.VERSION.SDK_INT >= 26) {
            requireNotNull(getSystemService(NotificationManager::class.java)).createNotificationChannel(
                NotificationChannel(CHANNEL, label, NotificationManager.IMPORTANCE_LOW)
            )
        }
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(label).setOngoing(true).build()
        try {
            startForeground(481, notification)
            val fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            if (!fine && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                stopSelf()
                return
            }
            val providers = manager.allProviders.filter {
                it == LocationManager.NETWORK_PROVIDER || (fine && it == LocationManager.GPS_PROVIDER)
            }
            if (providers.isEmpty()) stopSelf()
            providers.forEach { manager.requestLocationUpdates(it, 10000L, 0f, this) }
        } catch (error: SecurityException) {
            stopSelf()
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_NOT_STICKY
    override fun onLocationChanged(location: Location) { onLocation?.invoke(location) }
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}
    @Deprecated("Required on older Android versions")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}

    override fun onDestroy() {
        manager.removeUpdates(this)
        super.onDestroy()
    }
}
