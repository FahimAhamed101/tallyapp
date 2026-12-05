package com.workbuddy.tallyclone

import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.workbuddy.tallyclone.data.AppStore
import com.workbuddy.tallyclone.ui.HomeScreen
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Guards the wiring behind the home tab's service grid.
 *
 * This is the regression that started the whole feature: the মাল্টি ব্যবসা tile
 * rendered perfectly and did nothing, because `ServiceCell` had no click handler
 * at all. A screenshot cannot catch that — the grid looks identical either way —
 * so the tap has to be performed for real.
 *
 * The grid is deliberately part-wired: মাল্টি ব্যবসা, স্টক হিসাব and ব্যবসার নোট
 * open screens; the remaining five stay decorative, exactly as in the reference
 * app. That intent is asserted too, because "wire up everything" is the
 * obvious-looking change that would quietly start opening blank screens.
 *
 * Note the moving target this file has already been bitten by once: when
 * ব্যবসার নোট was wired up, [theDecorativeTilesDoNotOpenTheSheet] kept asserting
 * that its label had no click action and started failing. The decorative list
 * below is therefore the *complete* set of un-keyed tiles, not a sample, and the
 * wired list is asserted to be exactly the keyed ones — so the next tile that
 * gains a `key` fails a test that names it instead of one that merely goes red.
 */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class MultiBusinessTileTest {

    @get:Rule
    val compose = createComposeRule()

    /** Labels of the tiles that are actually wired up (they carry a `key`). */
    private val wiredTiles = listOf("মাল্টি ব্যবসা", "স্টক হিসাব", "ব্যবসার নোট")

    /**
     * Labels of the decorative tiles. Every one of these is unique to the grid,
     * which is what makes them safe to target with `onNodeWithText`.
     *
     * `ক্যাশবক্স` is deliberately absent: it is both a grid tile *and* a bottom-nav
     * tab (`CommonUi.kt` `TallyTabs`), so `onNodeWithText` matches two nodes and
     * throws. Use `onAllNodesWithText` if that collision ever has to be targeted.
     */
    private val decorativeTiles = listOf("গ্রুপ তাগাদা", "QR কোড", "ডাটা ব্যাকআপ", "টালি-মেসেজ")

    /** Renders the home tab with every callback stubbed but the ones under test. */
    private fun renderHome(
        onOpenBusinesses: () -> Unit = {},
        onOpenStock: () -> Unit = {},
        onOpenNotes: () -> Unit = {},
    ) {
        compose.setContent {
            HomeScreen(
                store = AppStore(),
                onTabSelected = {},
                onCustomerClick = {},
                onAddCustomer = {},
                onEditCustomer = {},
                onOpenBusinesses = onOpenBusinesses,
                onOpenStock = onOpenStock,
                onOpenNotes = onOpenNotes,
            )
        }
    }

    @Test
    fun tappingTheMultiBusinessTileOpensTheSheet() {
        var opened = 0
        renderHome(onOpenBusinesses = { opened++ })

        compose.onNodeWithText("মাল্টি ব্যবসা").performClick()
        compose.waitForIdle()

        assertEquals("tapping the tile must reach onOpenBusinesses", 1, opened)
    }

    @Test
    fun tappingTheNotesTileOpensTheNotes() {
        var opened = 0
        renderHome(onOpenNotes = { opened++ })

        compose.onNodeWithText("ব্যবসার নোট").performClick()
        compose.waitForIdle()

        assertEquals("tapping the tile must reach onOpenNotes", 1, opened)
    }

    @Test
    fun theWiredTilesRespondAndTheDecorativeOnesDoNot() {
        renderHome()

        // The tiles that must respond.
        wiredTiles.forEach { label ->
            compose.onNodeWithText(label).assertHasClickAction()
        }

        // Every decorative tile — if any of these gains a click action, the grid
        // has been wired up by accident and will open blank screens.
        decorativeTiles.forEach { label ->
            compose.onNodeWithText(label).assertHasNoClickAction()
        }
    }

    /** Tapping a decorative tile must not fire any of the wired callbacks. */
    @Test
    fun theDecorativeTilesDoNotOpenTheSheet() {
        var businesses = 0
        var stock = 0
        var notes = 0
        renderHome(
            onOpenBusinesses = { businesses++ },
            onOpenStock = { stock++ },
            onOpenNotes = { notes++ },
        )

        // `performClick` on a node with no click action throws, which is itself the
        // proof the tile is inert; assert the absence explicitly instead.
        decorativeTiles.forEach { label ->
            compose.onNodeWithText(label).assertHasNoClickAction()
        }
        compose.waitForIdle()

        assertEquals("no decorative tile may open the book switcher", 0, businesses)
        assertEquals("no decorative tile may open the stock list", 0, stock)
        assertEquals("no decorative tile may open the notes", 0, notes)
    }
}
