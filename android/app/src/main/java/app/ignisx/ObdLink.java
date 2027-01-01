package app.ignisx;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothSocket;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.regex.Pattern;

/** Serial connection to a classic Bluetooth ELM327 adapter. Read-only commands are the only ones sent. */
@SuppressWarnings("MissingPermission")
final class ObdLink {
    private static final UUID SERIAL_PORT = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    /* Adapter setup, live data, stored and pending codes. Mode 04 (clear codes) is deliberately absent. */
    private static final Pattern ALLOWED = Pattern.compile("AT[A-Z0-9]{1,6}|01[0-9A-F]{2}|03|07");

    private volatile BluetoothSocket socket;

    void connect(BluetoothAdapter adapter, String address) throws IOException {
        close();
        if (adapter == null || !adapter.isEnabled()) throw new IOException("Turn Bluetooth on first.");
        BluetoothSocket next = adapter.getRemoteDevice(address).createRfcommSocketToServiceRecord(SERIAL_PORT);
        socket = next;
        try {
            next.connect();
        } catch (IOException e) {
            close();
            throw new IOException("Could not reach the adapter. Check it is powered and paired.");
        }
    }

    String send(String command, int timeoutMs) throws IOException, InterruptedException {
        BluetoothSocket current = socket;
        if (current == null) throw new IOException("Adapter disconnected.");
        if (!ALLOWED.matcher(command).matches()) throw new IOException("Command not permitted.");
        InputStream in = current.getInputStream();
        OutputStream out = current.getOutputStream();
        while (in.available() > 0) in.read();
        out.write((command + "\r").getBytes(StandardCharsets.US_ASCII));
        out.flush();
        StringBuilder reply = new StringBuilder();
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            if (in.available() > 0) {
                int b = in.read();
                if (b == '>') return reply.toString();
                if (b > 0) reply.append((char) b);
            } else {
                Thread.sleep(10);
            }
        }
        throw new IOException("No response from the adapter.");
    }

    void close() {
        BluetoothSocket current = socket;
        socket = null;
        if (current != null) {
            try {
                current.close();
            } catch (IOException ignored) {
                // Already closed.
            }
        }
    }
}
