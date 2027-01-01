package app.ignisx;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Pure OBD-II reply parsing. No Android types, so it can be tested anywhere. */
final class Obd {
    static final int[] PIDS = {0x0C, 0x0D, 0x05, 0x11, 0x04, 0x2F, 0x42};
    static final String[] NAMES = {"Engine speed", "Vehicle speed (ECU)", "Coolant", "Throttle", "Engine load", "Fuel level", "Module voltage"};
    static final String[] UNITS = {"rpm", "km/h", "°C", "%", "%", "%", "V"};

    static List<String> lines(String raw) {
        List<String> out = new ArrayList<>();
        for (String l : raw.replace("SEARCHING...", "").split("[\r\n]+")) {
            String s = l.replaceAll("[\\s>]", "").toUpperCase(java.util.Locale.ROOT);
            if (!s.isEmpty()) out.add(s);
        }
        return out;
    }

    static String hex(int pid) {
        return String.format(java.util.Locale.ROOT, "%02X", pid);
    }

    /** Decoded value, or null when the reply does not contain one. */
    static Double value(String raw, int pid) {
        String head = "41" + hex(pid);
        int count = pid == 0x0C || pid == 0x42 ? 2 : 1;
        for (String line : lines(raw)) {
            if (!line.startsWith(head) || line.length() < 4 + count * 2) continue;
            try {
                int a = Integer.parseInt(line.substring(4, 6), 16);
                int b = count == 2 ? Integer.parseInt(line.substring(6, 8), 16) : 0;
                switch (pid) {
                    case 0x0C: return (a * 256 + b) / 4.0;
                    case 0x0D: return (double) a;
                    case 0x05: return a - 40.0;
                    case 0x42: return (a * 256 + b) / 1000.0;
                    default: return a * 100 / 255.0;
                }
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    static Set<Integer> supported(String raw, int base) {
        Set<Integer> found = new HashSet<>();
        String head = "41" + hex(base);
        for (String line : lines(raw)) {
            if (!line.startsWith(head) || line.length() < 12) continue;
            long bits = Long.parseLong(line.substring(4, 12), 16);
            for (int i = 0; i < 32; i++) if ((bits & (0x80000000L >>> i)) != 0) found.add(base + i + 1);
        }
        return found;
    }

    /** Fault codes from a mode 03 ("43") or 07 ("47") reply. CAN replies carry a count byte. */
    static List<String> codes(String raw, boolean can, String mode) {
        List<String> messages = new ArrayList<>();
        int multiLength = 0;
        StringBuilder multi = null;
        for (String line : lines(raw)) {
            if (line.matches("[0-9A-F]{3}")) {
                multiLength = Integer.parseInt(line, 16) * 2;
                multi = new StringBuilder();
            } else if (multi != null && line.matches("[0-9A-F]:[0-9A-F]+")) {
                multi.append(line.substring(2));
            } else {
                messages.add(line);
            }
        }
        if (multi != null) messages.add(multi.substring(0, Math.min(multiLength, multi.length())));
        Set<String> out = new LinkedHashSet<>();
        for (String m : messages) {
            if (!m.startsWith(mode)) continue;
            String d = m.substring(2);
            int limit = 999;
            if (can && d.length() >= 2) {
                limit = Integer.parseInt(d.substring(0, 2), 16);
                d = d.substring(2);
            }
            for (int i = 0; i + 4 <= d.length() && i / 4 < limit; i += 4) {
                String w = d.substring(i, i + 4);
                if (w.equals("0000") || !w.matches("[0-9A-F]{4}")) continue;
                int first = Integer.parseInt(w.substring(0, 1), 16);
                out.add("" + "PCBU".charAt(first >> 2) + (first & 3) + w.substring(1));
            }
        }
        return new ArrayList<>(out);
    }
}
