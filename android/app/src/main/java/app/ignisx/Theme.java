package app.ignisx;

/** The six presets. */
final class Theme {
    final String name;
    final int bg, surface, accent, text, muted, border, face;

    private Theme(String name, int bg, int surface, int accent, int text, int muted, int border, int face) {
        this.name = name;
        this.bg = bg;
        this.surface = surface;
        this.accent = accent;
        this.text = text;
        this.muted = muted;
        this.border = border;
        this.face = face;
    }

    static final Theme[] ALL = {
        new Theme("Original", 0xFF07090D, 0xFF151C26, 0xFF79CFFF, 0xFFF4F7FA, 0xFF8793A2, 0xFF232C38, 0),
        new Theme("Obsidian", 0xFF050506, 0xFF161417, 0xFFD9BD8B, 0xFFF6F2EA, 0xFF948C82, 0xFF2A2621, 1),
        new Theme("Titanium", 0xFF14171B, 0xFF272D35, 0xFFD5DEE8, 0xFFFAFBFC, 0xFF97A1AD, 0xFF3A424D, 1),
        new Theme("Arctic", 0xFF06121F, 0xFF11273D, 0xFFB5EAFF, 0xFFF2FBFF, 0xFF86A3BB, 0xFF1E3C58, 3),
        new Theme("Sport", 0xFF0A0808, 0xFF1D1617, 0xFFFF5348, 0xFFFFF7F5, 0xFFA38E8C, 0xFF362526, 2),
        new Theme("Midnight", 0xFF000000, 0xFF0B0D10, 0xFF8FB4D4, 0xFFDDE3E9, 0xFF69737E, 0xFF181C21, 4),
    };
}
