package app.ignisx;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.View;

/** Speed instrument with five faces. With no trusted reading it shows dashes and stays unlit. */
final class GaugeView extends View {
    static final String[] FACES = {"Arc", "Needle", "Segments", "Horizon", "Minimal"};
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Theme theme;
    private final Typeface numerals, text;
    private final int face, max;
    private final String unit;
    private Float target;
    private float shown;
    private String note = "";

    GaugeView(Context c, Theme theme, int face, boolean mph, Typeface numerals, Typeface text) {
        super(c);
        this.theme = theme;
        this.face = face;
        this.max = mph ? 120 : 200;
        this.unit = mph ? "mph" : "km/h";
        this.numerals = numerals;
        this.text = text;
    }

    void set(Float value, String message) {
        if (value == null) shown = 0;
        else if (target == null) shown = value;
        target = value;
        note = message;
        setContentDescription(value == null ? "Speed unavailable. " + message : Math.round(value) + " " + unit);
        invalidate();
    }

    private void line(Canvas c, double deg, float r1, float r2, int color, float width) {
        double a = Math.toRadians(deg);
        p.setColor(color);
        p.setStrokeWidth(width);
        c.drawLine((float) (250 + r1 * Math.cos(a)), (float) (250 + r1 * Math.sin(a)),
                (float) (250 + r2 * Math.cos(a)), (float) (250 + r2 * Math.sin(a)), p);
    }

    private void arc(Canvas c, float r, float start, float sweep, int color, float width) {
        p.setStyle(Paint.Style.STROKE);
        p.setColor(color);
        p.setStrokeWidth(width);
        c.drawArc(new RectF(250 - r, 250 - r, 250 + r, 250 + r), start, sweep, false, p);
    }

    private void words(Canvas c, String s, float x, float y, float size, int color, Typeface f) {
        p.setStyle(Paint.Style.FILL);
        p.setTypeface(f);
        p.setTextSize(size);
        p.setTextAlign(Paint.Align.CENTER);
        p.setColor(color);
        c.drawText(s, x, y, p);
    }

    @Override
    protected void onDraw(Canvas c) {
        float s = Math.min(getWidth() / 500f, getHeight() / 430f);
        c.translate((getWidth() - 500 * s) / 2, (getHeight() - 430 * s) / 2);
        c.scale(s, s);
        float f = target == null ? 0 : Math.min(shown / max, 1);
        int faint = (theme.muted & 0x00FFFFFF) | 0x30000000;

        if (face <= 1) {
            if (face == 1) arc(c, 236, 127, 286, (theme.muted & 0x00FFFFFF) | 0x77000000, 5);
            arc(c, 222, 135, 270, faint, face == 0 ? 7 : 2);
            if (f > 0 && face == 0) {
                arc(c, 222, 135, 270 * f, (theme.accent & 0x00FFFFFF) | 0x28000000, 22);
                arc(c, 222, 135, 270 * f, theme.accent, 7);
            }
            for (int v = 0; v <= max; v += 5) {
                boolean major = v % 20 == 0;
                double a = 135 + 270.0 * v / max;
                line(c, a, 208, major ? 194 : 202, target != null && v <= shown ? theme.accent : theme.muted, major ? 2.5f : 1);
                if (major) words(c, String.valueOf(v), (float) (250 + 172 * Math.cos(Math.toRadians(a))),
                        (float) (255 + 172 * Math.sin(Math.toRadians(a))), 15, theme.muted, text);
            }
            if (target != null) line(c, 135 + 270 * f, face == 1 ? 110 : 200, face == 1 ? 205 : 236, face == 1 ? theme.accent : theme.text, 4);
        } else if (face == 2) {
            for (int i = 0; i < 45; i++) {
                boolean on = i < Math.round(f * 45), hot = i >= 34;
                arc(c, 214, 136.2f + i * 6, 3.6f, on ? (hot ? theme.accent : theme.text) : faint, 26);
            }
        } else if (face == 3) {
            arc(c, 236, 180, 180, faint, 3);
            if (f > 0) arc(c, 236, 180, 180 * f, theme.accent, 6);
            for (int v = 0; v <= max; v += 20) line(c, 180 + 180.0 * v / max, 224, 212, theme.muted, 2);
        } else {
            p.setStrokeWidth(3);
            p.setColor(faint);
            c.drawLine(70, 370, 430, 370, p);
            p.setColor(theme.accent);
            c.drawLine(70, 370, 70 + 360 * f, 370, p);
        }

        boolean big = face >= 3;
        words(c, target == null ? "– –" : String.valueOf(Math.round(shown)), 250, 285,
                target == null ? 78 : big ? 150 : 124, target == null ? theme.muted : theme.text, numerals);
        words(c, unit, 250, 320, 20, theme.muted, text);
        words(c, note, 250, 346, 15, theme.muted, text);

        if (target != null && Math.abs(target - shown) > 0.3f) {
            shown += (target - shown) * 0.18f;
            postInvalidateOnAnimation();
        } else if (target != null && shown != target) {
            shown = target;
            postInvalidateOnAnimation();
        }
    }
}
