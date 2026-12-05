package com.workbuddy.tallyclone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.workbuddy.tallyclone.data.AppStore
import kotlin.math.abs

/**
 * ক্যাশবক্স মিলাই — count the drawer and compare it with what the app thinks is
 * in it.
 *
 * The two halves of the flow the reference shows: first the counted amount is
 * typed, then the comparison is drawn. The result deliberately does **not**
 * offer to "fix" the difference by writing an entry: a discrepancy is a symptom
 * (a sale, an expense or an owner withdrawal that was never recorded), and the
 * only honest advice is which of those to go and record. Silently posting a
 * balancing entry would make the books agree with the drawer while destroying
 * the record of what actually happened.
 *
 * The amount is typed on the system numeric keyboard. The reference uses its own
 * calculator pad, which is a presentation choice; the behaviour — a counted
 * figure and a difference — is the same, and the system keypad is the one the
 * user's own locale and input method already know.
 */
@Composable
fun CashReconcileScreen(
    store: AppStore,
    onBack: () -> Unit,
    onOpenReport: () -> Unit,
) {
    var typed by remember { mutableStateOf("") }
    var checked by remember { mutableStateOf(false) }

    // Null until the cashbox has loaded. The comparison is refused rather than
    // guessed while it is: with no figure there is nothing to reconcile against,
    // and treating "not loaded yet" as zero would report the whole drawer as a
    // surplus.
    val inApp = store.cashbox?.currentCashRaw
    val counted = parseTallyAmount(typed)
    val diff = (inApp ?: 0.0) - counted // > 0: money missing, < 0: surplus

    Column(
        Modifier
            .fillMaxSize()
            .background(TallyColors.PageWhite),
    ) {
        Spacer(Modifier.windowInsetsTopHeight(WindowInsets.statusBars))

        Row(
            Modifier
                .fillMaxWidth()
                .height(56.dp)
                .padding(start = 8.dp, end = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(40.dp)
                    .clip(androidx.compose.foundation.shape.CircleShape)
                    .clickable { onBack() }
                    .backSemantics(),
                contentAlignment = Alignment.Center,
            ) {
                LineIcon(TallyIcons.ArrowLeft, TallyColors.TextPrimary, 24.dp, strokeWidth = 2.2f)
            }
            Spacer(Modifier.width(6.dp))
            Text(
                text = "ক্যাশবক্স মিলাই",
                fontSize = 17.sp,
                fontWeight = FontWeight.Bold,
                color = TallyColors.TextPrimary,
                modifier = Modifier.weight(1f),
            )
            // The report pill disappears once the comparison is drawn: the result
            // screen's only exits are ঠিক আছে and back, exactly as the reference
            // shows.
            if (!checked) {
                PillButton(
                    label = "রিপোর্ট",
                    background = TallyColors.ReportPill,
                    textColor = TallyColors.Primary,
                    icon = TallyIcons.Document,
                    iconColor = TallyColors.Primary,
                    onClick = onOpenReport,
                )
            }
        }
        Hairline()

        if (!checked) {
            Column(
                Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
            ) {
                Spacer(Modifier.height(18.dp))
                TallyLabelledField(
                    label = "ক্যাশবক্সে আছে",
                    value = typed,
                    onValueChange = { typed = it },
                    prefix = "৳",
                    keyboardType = KeyboardType.Decimal,
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "ক্যাশবক্স গুনে মোট টাকার পরিমাণ লিখুন",
                    fontSize = 13.sp,
                    color = TallyColors.TextHint,
                )
            }
            ConfirmButton(
                label = "পরবর্তী",
                // Digits, not "not blank": the comparison is arithmetic, so a
                // field holding letters has nothing to compare.
                enabled = typed.any { it.isDigit() } && inApp != null,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                onClick = { checked = true },
            )
            Spacer(Modifier.navigationBarsPadding())
        } else {
            val matched = abs(diff) < 0.005
            Column(
                Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(16.dp),
            ) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(TallyColors.FieldGray)
                        .padding(14.dp),
                ) {
                    ReconcileRow(
                        label = "বর্তমান ক্যাশ (এন্ট্রি করা)",
                        value = bengaliAmount(inApp ?: 0.0),
                        color = TallyColors.TextPrimary,
                    )
                    Spacer(Modifier.height(8.dp))
                    ReconcileRow(
                        label = "ক্যাশবক্সে আছে",
                        value = bengaliAmount(counted),
                        color = TallyColors.TextPrimary,
                    )
                    if (!matched) {
                        Spacer(Modifier.height(10.dp))
                        Hairline()
                        Spacer(Modifier.height(10.dp))
                        ReconcileRow(
                            label = if (diff > 0) "টাকা ঘাটতি" else "টাকা বেশি",
                            value = bengaliAmount(abs(diff)),
                            color = TallyColors.ZeroRed,
                            bold = true,
                        )
                        Text(
                            text = if (diff > 0) {
                                "অ্যাপে এন্ট্রি করা হয়নি"
                            } else {
                                "অ্যাপে আয় এন্ট্রি করা হয়নি"
                            },
                            fontSize = 12.sp,
                            color = TallyColors.TextHint,
                        )
                    }
                }

                Spacer(Modifier.weight(1f))

                Text(
                    text = when {
                        matched -> "ক্যাশ মিলে গেছে।"
                        diff > 0 ->
                            "অনুগ্রহ করে ক্যাশ কেনা, খরচ বা মালিক নিল এন্ট্রি করে ক্যাশ মিলিয়ে নিন।"
                        else ->
                            "অনুগ্রহ করে ক্যাশ বেচা বা মালিক দিল এন্ট্রি করে ক্যাশ মিলিয়ে নিন।"
                    },
                    fontSize = 15.sp,
                    color = TallyColors.TextPrimary,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            ConfirmButton(
                label = "ঠিক আছে",
                enabled = true,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                onClick = onBack,
            )
            Spacer(Modifier.navigationBarsPadding())
        }
    }
}

@Composable
private fun ReconcileRow(
    label: String,
    value: String,
    color: Color,
    bold: Boolean = false,
) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            text = label,
            fontSize = 14.sp,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
            color = TallyColors.TextSecondary,
            modifier = Modifier.weight(1f),
        )
        Text(
            text = value,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            color = color,
        )
    }
}
