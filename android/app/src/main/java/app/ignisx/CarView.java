package app.ignisx;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.view.View;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Original illustration of a Belta-inspired sedan, side view. A drawing, not a scan. */
final class CarView extends View {
    private static final String BODY = "M14 318C8 292 10 262 22 240C34 222 62 212 100 206C158 196 228 190 290 184C344 138 404 82 462 56C512 36 570 32 626 35C690 38 738 52 778 78C818 104 852 136 884 156C942 154 1000 156 1046 164C1062 170 1068 186 1070 210L1078 262C1080 292 1074 318 1058 332C1040 344 1000 346 946 346C944 296 906 244 857 244C808 244 770 292 768 348L309 348C307 292 269 244 220 244C171 244 133 292 131 346C92 346 46 344 28 336Z";
    private static final String GLASS = "M318 184C366 142 420 90 468 68C516 48 574 45 626 47C684 50 728 62 766 88C790 104 812 128 826 150C806 162 780 166 740 167C600 170 440 176 318 184Z";
    private static final String LAMP = "M24 238C48 220 92 212 142 208C130 226 100 238 56 242C42 244 30 243 24 238Z";
    private static final String TAIL = "M986 160C1018 162 1046 166 1056 174C1064 188 1066 204 1068 222C1042 224 1018 218 1006 206C996 194 990 178 986 160Z";
    private static final String RIM = "M22 240C34 222 62 212 100 206C158 196 228 190 290 184C344 138 404 82 462 56C512 36 570 32 626 35C690 38 738 52 778 78C818 104 852 136 884 156C942 154 1000 156 1046 164";

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path body = path(BODY), glass = path(GLASS), lamp = path(LAMP), tail = path(TAIL), rim = path(RIM);
    private final int accent;

    CarView(Context c, int accent) {
        super(c);
        this.accent = accent;
        setContentDescription("Illustration of a Belta-inspired sedan");
    }

    /** Understands the absolute M, L, C and Z commands used above. */
    static Path path(String d) {
        Path out = new Path();
        Matcher m = Pattern.compile("([MLCZ])([^MLCZ]*)").matcher(d);
        while (m.find()) {
            String[] parts = m.group(2).trim().split("\\s+");
            float[] n = new float[parts[0].isEmpty() ? 0 : parts.length];
            for (int i = 0; i < n.length; i++) n[i] = Float.parseFloat(parts[i]);
            switch (m.group(1)) {
                case "M": out.moveTo(n[0], n[1]); break;
                case "L": out.lineTo(n[0], n[1]); break;
                case "C": for (int i = 0; i + 5 < n.length; i += 6) out.cubicTo(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5]); break;
                default: out.close();
            }
        }
        return out;
    }

    private void fill(Canvas c, Path path, int color) {
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        c.drawPath(path, p);
    }

    private void stroke(Canvas c, Path path, int color, float width) {
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
        p.setColor(color);
        c.drawPath(path, p);
    }

    private void circle(Canvas c, float x, float y, float r, int color, float strokeWidth) {
        p.setStyle(strokeWidth > 0 ? Paint.Style.STROKE : Paint.Style.FILL);
        p.setStrokeWidth(strokeWidth);
        p.setColor(color);
        c.drawCircle(x, y, r, p);
    }

    @Override
    protected void onDraw(Canvas c) {
        float s = Math.min(getWidth() / 1100f, getHeight() / 420f);
        c.translate((getWidth() - 1090 * s) / 2, (getHeight() - 420 * s) / 2);
        c.scale(s, s);
        p.setStyle(Paint.Style.FILL);
        p.setColor((accent & 0x00FFFFFF) | 0x22000000);
        c.drawOval(0, 378, 1090, 418, p);
        p.setShader(new LinearGradient(0, 35, 0, 350,
                new int[]{0xFFE9EEF4, 0xFF8D9BAA, 0xFFD5DDE6, 0xFF8D9BAA, 0xFF2B343F},
                new float[]{0, .34f, .52f, .6f, 1}, Shader.TileMode.CLAMP));
        p.setColor(0xFFFFFFFF);
        c.drawPath(body, p);
        p.setShader(null);
        fill(c, glass, 0xFF101925);
        stroke(c, glass, 0xFFC8D3DF, 2);
        p.setColor(0xFF05080C);
        p.setStrokeWidth(13);
        c.drawLine(568, 49, 578, 171, p);
        p.setStrokeWidth(3);
        p.setColor(0x99FFFFFF);
        c.drawLine(40, 250, 1064, 204, p);
        fill(c, lamp, 0xFFDDEBFA);
        fill(c, tail, 0xFFB5262E);
        for (float x : new float[]{220, 857}) {
            circle(c, x, 326, 74, 0xFF05070A, 0);
            circle(c, x, 326, 50, 0xFF10161E, 0);
            circle(c, x, 326, 50, 0xFFC3CDD8, 5);
            p.setColor(0xFFAEB9C5);
            p.setStrokeWidth(10);
            for (int i = 0; i < 5; i++) {
                double a = Math.toRadians(i * 72 - 82);
                c.drawLine(x, 326, x + (float) Math.cos(a) * 46, 326 + (float) Math.sin(a) * 46, p);
            }
            circle(c, x, 326, 15, 0xFF6D7987, 0);
        }
        stroke(c, rim, accent, 3);
    }
}
