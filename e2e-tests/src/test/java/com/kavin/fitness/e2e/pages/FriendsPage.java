package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;

/**
 * Community's friends pieces: the bell and its Notifications sheet, the Add
 * friend sheet, the Friends tab and a friend's sheet.
 */
public class FriendsPage {
    private final Page page;

    private static final String PAGE = ".lb-page";
    private static final String BELL = ".fr-bell";
    private static final String DIALOG = "dialog.modal-box";
    private static final String VIEW_FRIENDS =
            "[role='group'][aria-label='View'] button:text-is(\"Friends\")";
    private static final String FRIEND_ROW = ".fr-view button.fr-row";
    private static final String ERROR = ".fr-error";

    public FriendsPage(Page page) {
        this.page = page;
    }

    public void open(String baseUrl) {
        page.navigate(baseUrl + "/community");
        page.locator(PAGE).waitFor();
    }

    /** The bell's accessible name: "Notifications" or "Notifications, N new". */
    public String bellLabel() {
        return page.locator(BELL).getAttribute("aria-label");
    }

    /** Waits until the bell says something new is waiting. */
    public void awaitBellBadge() {
        page.locator(BELL + " .fr-badge").waitFor();
    }

    public void openNotifications() {
        page.locator(BELL).click();
        dialog("Notifications").waitFor();
    }

    public void acceptInviteFrom(String username) {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions()
                .setName("Accept invite from " + username).setExact(true)).click();
    }

    /** From the open Notifications sheet, or else the Friends tab, open Add friend. */
    public void openAddFriend() {
        Locator from = page.locator(DIALOG).count() > 0 ? page.locator(DIALOG) : page.locator(".fr-view");
        from.getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName("Add friend").setExact(true)).click();
        dialog("Add friend").waitFor();
    }

    public void findUsername(String username) {
        Locator sheet = dialog("Add friend");
        sheet.getByLabel("Username").fill(username);
        sheet.getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName("Find").setExact(true)).click();
    }

    /** The red line under the field, waited for. */
    public String awaitError() {
        Locator error = dialog("Add friend").locator(ERROR);
        error.waitFor();
        return error.innerText();
    }

    public void sendInvite() {
        Locator sheet = dialog("Add friend");
        sheet.getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName("Send invite").setExact(true)).click();
        sheet.waitFor(new Locator.WaitForOptions()
                .setState(com.microsoft.playwright.options.WaitForSelectorState.DETACHED));
    }

    public void closeSheet() {
        page.keyboard().press("Escape");
        page.locator(DIALOG).first().waitFor(new Locator.WaitForOptions()
                .setState(com.microsoft.playwright.options.WaitForSelectorState.DETACHED));
    }

    public void showFriendsTab() {
        page.locator(VIEW_FRIENDS).click();
        page.locator(".fr-view").waitFor();
    }

    private Locator friendRow(String username) {
        return page.locator(FRIEND_ROW).filter(new Locator.FilterOptions()
                .setHas(page.locator(".fr-name").getByText(username, new Locator.GetByTextOptions().setExact(true))));
    }

    public void awaitFriend(String username) {
        friendRow(username).waitFor();
    }

    public void awaitNoFriend(String username) {
        friendRow(username).waitFor(new Locator.WaitForOptions()
                .setState(com.microsoft.playwright.options.WaitForSelectorState.DETACHED));
    }

    /** Opens the friend's sheet from the Friends tab and taps Remove friend. */
    public void removeFriend(String username) {
        friendRow(username).click();
        dialog(username).getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName("Remove friend").setExact(true)).click();
    }

    private Locator dialog(String title) {
        return page.locator(DIALOG).filter(new Locator.FilterOptions()
                .setHas(page.locator(".modal-title").getByText(title, new Locator.GetByTextOptions().setExact(true))));
    }
}
