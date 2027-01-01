package app.ignisx;

import android.service.notification.NotificationListenerService;

/** Enabled by the user in system settings. Nothing is stored or sent anywhere. */
public class NotificationService extends NotificationListenerService {
    static volatile NotificationService instance;

    @Override
    public void onListenerConnected() {
        instance = this;
    }

    @Override
    public void onListenerDisconnected() {
        instance = null;
    }
}
