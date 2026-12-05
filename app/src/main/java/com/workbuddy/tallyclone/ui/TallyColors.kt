package com.workbuddy.tallyclone.ui

import androidx.compose.ui.graphics.Color

/**
 * The app palette.
 *
 * The chrome is built from the blue of the supplied app icon — an azure-to-royal
 * ramp sampled straight out of the launcher mipmaps (#0080F0 at the highlight,
 * #0050E0 in the body, #0030B0 in the shade, #000030 in the deepest shadow), so
 * the launcher icon and the interface read as one product.
 *
 * Deliberately NOT blue: the money-direction colours. Red means "পাবো"
 * (receivable) and green means "দেবো" (payable); the same pair marks স্টক ইন
 * against স্টক আউট, income against expense rows, and the স্টক কম warning. Those
 * are semantics, not decoration — repainting them to match the theme would make
 * the ledger lie. Gold survives for the crown and the premium marks, mirroring
 * the gold coins in the icon.
 *
 * Every colour here is therefore one of three things: brand blue, a neutral, or
 * a money/danger semantic that is intentionally left alone.
 */
object TallyColors {

    // ---- blue gradient behind the status bar + toolbar -----------------
    val HeaderStart = Color(0xFF1F7FE8)
    val HeaderEnd = Color(0xFF0A3A96)

    // ---- surfaces ------------------------------------------------------
    val PageWhite = Color(0xFFFFFFFF)
    val CardTint = Color(0xFFF3F8FE)
    val FieldGray = Color(0xFFF2F2F2)
    val DividerGray = Color(0xFFE6E6E6)

    // ---- money direction: receivable / money out (semantic, not themed) --
    val ZeroRed = Color(0xFFB81414)
    val PaboRed = Color(0xFFE61919)
    val BadgeRed = Color(0xFFE61919)

    // ---- money direction: payable / money in (semantic, not themed) -----
    val ZeroGreen = Color(0xFF1C7D50)
    val DeboGreen = Color(0xFF4CAF50)
    val AvatarBg = Color(0xFFD1FAD1)

    // ---- brand blue: the CTA, the active nav tab, the drawer headings ---
    val Primary = Color(0xFF0D5FD6)
    val NavActive = Color(0xFF0D5FD6)
    val NavActiveBg = Color(0xFFE4EFFC)
    val SectionLabel = Color(0xFF0A3A9E)

    // ---- service-icon line art + soft shadow tints ---------------------
    val GlyphGreen = Color(0xFF2E9E2E)
    val GlyphBlue = Color(0xFF1565D8)
    val GlyphTeal = Color(0xFF0E97C6)

    val ShadowGreen = Color(0xFFBDF5B8)
    val ShadowBlue = Color(0xFFC6DCF9)
    val ShadowTeal = Color(0xFFC4E9F6)

    // ---- text ----------------------------------------------------------
    val TextPrimary = Color(0xFF1A1A1A)
    val TextStrong = Color(0xFF000000)
    val TextBody = Color(0xFF333333)
    val TextSecondary = Color(0xFF4D4D4D)
    val TextHint = Color(0xFF6B6B6B)
    val CrownGold = Color(0xFFD9A93C)

    // ---- cashbox dashboard ---------------------------------------------
    val CashboxTint = Color(0xFFE9F2FD)
    val ReportPill = Color(0xFFCFE2FA)
    val SoftPill = Color(0xFFF5F5F5)
    val RowGreenCircle = Color(0xFFEDF7EE)
    val RowRedCircle = Color(0xFFF3D0D1)
    val RowGreenIcon = Color(0xFF4CAF50)
    val RowRedIcon = Color(0xFFC4161C)
    val AmountGreen = Color(0xFF34C759)
    val AmountRed = Color(0xFFB82329)

    // ---- menu drawer ---------------------------------------------------
    val MenuAvatar = Color(0xFF2E8BF5)
    val MenuAccentRow = Color(0xFFC3DAF7)

    // ---- wallet --------------------------------------------------------
    val MutedIcon = Color(0xFFC9C9C9)
    val MutedText = Color(0xFF9E9E9E)
    val WalletHero = Color(0xFF0D5FD6)
    val WalletHeroCheck = Color(0xFF3AAE4C)

    // ---- forms ---------------------------------------------------------
    val FieldBorder = Color(0xFFCCCCCC)
    val DisabledFill = Color(0xFFDCE7F5)
    val CreditAvatar = Color(0xFF2E8BF5)
    val InfoBlue = Color(0xFF2685D9)
    val InfoBg = Color(0xFFEDF5FC)
    val CalloutBorder = Color(0xFFA8C9F0)
    val Scrim = Color(0x66000000)
}
