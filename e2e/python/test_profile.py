"""
Profile modal tests: open, show user data, save changes, validation, theme choice.
"""
import json
import re

from playwright.sync_api import Page, expect

from conftest import paginated, fulfill_json, MOCK_USER, MOCK_WATCHED_ITEM, mock_tmdb_movies


def open_profile_modal(page: Page) -> None:
    """Click the avatar to open the profile modal."""
    # The modal checks whether a TMDB account is connected as it opens.
    page.route("**/api/tmdb-auth/status/**", lambda r: fulfill_json(r, {"connected": False, "needsReconnect": False}))
    # The avatar is a clickable element wrapping the user initials in the sidebar
    page.locator(".ant-avatar").first.click()
    expect(page.locator(".ant-modal")).to_be_visible(timeout=5_000)


class TestProfileModalOpen:
    def test_profile_modal_opens_from_avatar(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        expect(authed_page.get_by_text("Edit Profile")).to_be_visible()

    def test_profile_modal_shows_username(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        expect(authed_page.locator(".ant-modal").get_by_label("Username")).to_have_value("testuser")

    def test_profile_modal_shows_email(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        expect(authed_page.locator(".ant-modal").get_by_label("Email")).to_have_value("t@t.com")

    def test_profile_modal_close_via_button(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        authed_page.locator(".ant-modal-close").click()
        expect(authed_page.locator(".ant-modal")).not_to_be_visible()


def save_button(page: Page):
    # The modal has footer={null}; Save is the form's own submit button.
    return page.locator(".ant-modal").get_by_role("button", name="Save Changes")


class TestProfileSave:
    def test_profile_save_changes_success(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        sent = []

        def profile(r):
            sent.append(r.request.post_data_json)
            fulfill_json(r, {**MOCK_USER, "first_name": "Test"})

        authed_page.route("**/api/auth/profile/**", profile)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        authed_page.locator(".ant-modal").get_by_label("First Name").fill("Test")
        save_button(authed_page).click()
        expect(authed_page.get_by_text("Profile updated successfully.")).to_be_visible(timeout=5_000)
        expect(authed_page.locator(".ant-modal")).not_to_be_visible()
        assert sent and sent[0]["first_name"] == "Test"
        # Unchanged email and no new password: no password field is sent.
        assert "current_password" not in sent[0] and "new_password" not in sent[0]

    def test_rename_sends_the_current_password(self, authed_page: Page):
        # account-security: a username change needs the current password.
        mock_tmdb_movies(authed_page)
        sent = []

        def profile(r):
            sent.append(r.request.post_data_json)
            fulfill_json(r, {**MOCK_USER, "username": "renamed"})

        authed_page.route("**/api/auth/profile/**", profile)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        modal = authed_page.locator(".ant-modal")
        expect(modal.get_by_text("Required to change username, email or password")).to_be_visible()
        modal.get_by_label("Username").fill("renamed")
        modal.get_by_label("Current Password").fill("Xk9#mQ2vTz8p")
        save_button(authed_page).click()
        expect(authed_page.get_by_text("Profile updated successfully.")).to_be_visible(timeout=5_000)
        assert sent and sent[0]["username"] == "renamed"
        assert sent[0]["current_password"] == "Xk9#mQ2vTz8p"

    def test_profile_save_error_keeps_dialog_open(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.route("**/api/auth/profile/**", lambda r: r.fulfill(
            status=400, content_type="application/json",
            body='{"username": ["This username is already taken."]}'
        ))
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        save_button(authed_page).click()
        expect(authed_page.locator(".ant-message-notice-content")).to_contain_text(
            "This username is already taken.", timeout=8_000
        )
        expect(authed_page.locator(".ant-modal")).to_be_visible()
        expect(authed_page.get_by_text("Profile updated successfully.")).not_to_be_visible()


class TestProfileValidation:
    def test_profile_empty_username_shows_validation(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        authed_page.locator(".ant-modal").get_by_label("Username").fill("")
        save_button(authed_page).click()
        # The catch-all fails the test at teardown if a PATCH went out anyway.
        expect(authed_page.locator(".ant-modal .ant-form-item-explain-error")).to_have_text("Required.")

    def test_profile_password_mismatch_shows_validation(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        open_profile_modal(authed_page)
        modal = authed_page.locator(".ant-modal")
        modal.get_by_label("New Password").fill("newpassword")
        modal.get_by_label("Confirm Password").fill("differentpassword")
        save_button(authed_page).click()
        expect(modal.get_by_text("Passwords do not match.")).to_be_visible(timeout=5_000)


def pick_theme(page: Page, current: str, choice: str) -> None:
    """Opens the sidebar's theme menu (system-theme) and picks a choice."""
    page.get_by_role("button", name=f"Theme: {current}").click()
    page.get_by_role("menu").get_by_role("menuitem", name=re.compile(choice)).click()


class TestThemeToggle:
    def test_theme_control_is_named_for_the_current_choice(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        # No saved theme: System, on the dark device conftest pins.
        expect(authed_page.get_by_role("button", name="Theme: System")).to_be_visible()

    def test_theme_choice_changes_the_page_and_the_button_name(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        expect(authed_page.locator("body")).to_have_class(re.compile(r"dark-theme"))
        pick_theme(authed_page, "System", "Light")
        expect(authed_page.get_by_role("button", name="Theme: Light")).to_be_visible()
        expect(authed_page.locator("body")).not_to_have_class(re.compile(r"dark-theme"))

    def test_theme_choice_persists_after_navigation(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        authed_page.route("**/api/watchlist/**", lambda r: fulfill_json(r, paginated([])))
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        expect(authed_page.locator("body")).to_have_class(re.compile(r"dark-theme"))
        pick_theme(authed_page, "System", "Light")
        expect(authed_page.get_by_role("button", name="Theme: Light")).to_be_visible()
        expect(authed_page.locator("body")).not_to_have_class(re.compile(r"dark-theme"))
        # Navigate away and back (full page loads, so it comes from storage)
        authed_page.goto("/watchlist")
        expect(authed_page.get_by_text("My Watchlist (0)")).to_be_visible(timeout=8_000)
        authed_page.goto("/movies")
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        expect(authed_page.get_by_role("button", name="Theme: Light")).to_be_visible()
        expect(authed_page.locator("body")).not_to_have_class(re.compile(r"dark-theme"))


# --- fix-account-edges ---------------------------------------------------------

def goto_movies(page: Page) -> None:
    mock_tmdb_movies(page)
    page.goto("/movies")
    expect(page.get_by_role("article").first).to_be_visible(timeout=10_000)


def close_profile_modal(page: Page) -> None:
    page.locator(".ant-modal-close").click()
    expect(page.locator(".ant-modal")).not_to_be_visible()


def open_data_tab(page: Page) -> None:
    page.locator(".ant-modal").get_by_role("tab", name="Data & TMDB").click()


class TestProfileDialogStartsFresh:
    def test_unsaved_edits_and_passwords_gone_on_reopen(self, authed_page: Page):
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        modal = authed_page.locator(".ant-modal")
        modal.get_by_label("First Name").fill("Draft name")
        modal.get_by_label("Current Password").fill("typed-secret")
        modal.get_by_label("New Password").fill("another-secret")
        close_profile_modal(authed_page)

        open_profile_modal(authed_page)
        expect(modal.get_by_label("First Name")).to_have_value("")
        expect(modal.get_by_label("Current Password")).to_have_value("")
        expect(modal.get_by_label("New Password")).to_have_value("")

    def test_profile_changed_while_closed_shows_new_values(self, authed_page: Page):
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        close_profile_modal(authed_page)
        # Another tab saved the profile: same account, new first name.
        authed_page.evaluate(
            """() => {
              const u = JSON.parse(localStorage.getItem('cinedb_user'));
              localStorage.setItem('cinedb_user', JSON.stringify({ ...u, first_name: 'Elsewhere' }));
              window.dispatchEvent(new StorageEvent('storage', { key: 'cinedb_user' }));
            }"""
        )
        open_profile_modal(authed_page)
        expect(authed_page.locator(".ant-modal").get_by_label("First Name")).to_have_value("Elsewhere")


class TestProfileWithoutEmail:
    def test_no_email_account_saves_profile(self, authed_page: Page):
        authed_page.add_init_script(
            f"localStorage.setItem('cinedb_user', JSON.stringify({json.dumps({**MOCK_USER, 'email': ''})}));"
        )
        sent = []

        def profile(r):
            sent.append(r.request.post_data_json)
            fulfill_json(r, {**MOCK_USER, "email": "", "first_name": "Nora"})

        authed_page.route("**/api/auth/profile/**", profile)
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        authed_page.locator(".ant-modal").get_by_label("First Name").fill("Nora")
        save_button(authed_page).click()
        expect(authed_page.get_by_text("Profile updated successfully.")).to_be_visible(timeout=5_000)
        assert sent and sent[0]["email"] == ""
        assert "current_password" not in sent[0]


class TestExportAll:
    def test_failed_watched_load_blocks_export_and_retry_recovers(self, authed_page: Page):
        state = {"fail": True}

        def watched(r):
            if state["fail"]:
                r.fulfill(status=500, content_type="application/json", body="{}")
            else:
                fulfill_json(r, paginated([]))

        authed_page.route("**/api/watched/**", watched)
        # Export reads follows (base mock) and episode progress at click time.
        authed_page.route("**/api/episode-progress/**", lambda r: fulfill_json(r, paginated([])))
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        open_data_tab(authed_page)
        modal = authed_page.locator(".ant-modal")
        downloads = []
        authed_page.on("download", lambda d: downloads.append(d))

        modal.get_by_role("button", name="Export All Data (ZIP)").click()
        alert = modal.get_by_role("alert").filter(has_text="Couldn't load your watched history")
        expect(alert).to_be_visible(timeout=5_000)
        assert not downloads

        state["fail"] = False
        alert.get_by_role("button", name="Retry").click()
        expect(alert).not_to_be_visible()
        with authed_page.expect_download(timeout=10_000) as info:
            modal.get_by_role("button", name="Export All Data (ZIP)").click()
        assert info.value.suggested_filename.startswith("cinedb-backup-")

    def test_loading_library_shows_loading_button(self, authed_page: Page):
        # Ratings never answer: the library is still loading when the dialog opens.
        authed_page.route("**/api/ratings/**", lambda r: None)
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        open_data_tab(authed_page)
        button = authed_page.locator(".ant-modal").get_by_role("button", name="Loading library…")
        expect(button).to_be_visible()
        expect(button).to_have_class(re.compile(r"ant-btn-loading"))


class TestTmdbErrors:
    def test_disconnect_network_failure_says_server_unreachable(self, authed_page: Page):
        goto_movies(authed_page)
        authed_page.route("**/api/tmdb-auth/disconnect/**", lambda r: r.abort())
        # Connected, so the dialog offers Disconnect (open_profile_modal mocks "not connected").
        authed_page.route("**/api/tmdb-auth/status/**", lambda r: fulfill_json(r, {"connected": True, "needsReconnect": False}))
        authed_page.locator(".ant-avatar").first.click()
        expect(authed_page.locator(".ant-modal")).to_be_visible(timeout=5_000)
        open_data_tab(authed_page)
        authed_page.locator(".ant-modal").get_by_role("button", name="Disconnect").click()
        expect(authed_page.locator(".ant-message-notice-content")).to_contain_text(
            "Can't reach the server. Check your connection and try again.", timeout=8_000
        )

    def test_status_check_pending_offers_neither_action(self, authed_page: Page):
        goto_movies(authed_page)
        held = []
        authed_page.route("**/api/tmdb-auth/status/**", lambda r: held.append(r))
        authed_page.locator(".ant-avatar").first.click()
        expect(authed_page.locator(".ant-modal")).to_be_visible(timeout=5_000)
        open_data_tab(authed_page)
        modal = authed_page.locator(".ant-modal")
        expect(modal.get_by_text("Checking TMDB connection…")).to_be_visible(timeout=5_000)
        expect(modal.get_by_role("button", name="Connect TMDB Account")).to_have_count(0)
        expect(modal.get_by_role("button", name="Disconnect")).to_have_count(0)

        assert held, "the status check was never requested"
        fulfill_json(held[0], {"connected": False, "needsReconnect": False})
        expect(modal.get_by_role("button", name="Connect TMDB Account")).to_be_visible(timeout=5_000)


# --- account-safety-net --------------------------------------------------------

def open_danger_tab(page: Page) -> None:
    page.locator(".ant-modal").get_by_role("tab", name="Danger Zone").click()


def confirm_clear(page: Page) -> None:
    modal = page.locator(".ant-modal")
    modal.get_by_label("Password to clear your library").fill("correct-horse")
    modal.get_by_role("button", name="Clear My Library").click()
    page.locator(".ant-popover").get_by_role("button", name="Clear Library").click()


CLEARED = {"watched": 1, "watchlist": 0, "ratings": 0, "lists": 0, "listItems": 0, "followed": 0, "episodeProgress": 0}


class TestDangerZone:
    def test_backup_offered_beside_the_destructive_actions(self, authed_page: Page):
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        open_danger_tab(authed_page)
        modal = authed_page.locator(".ant-modal")
        expect(modal.get_by_role("button", name="Download a backup first")).to_be_visible()
        expect(modal.get_by_role("button", name="Clear My Library")).to_be_disabled()
        expect(modal.get_by_role("button", name="Delete Account")).to_be_disabled()

    def test_clear_empties_the_library_without_a_reload(self, authed_page: Page):
        state = {"cleared": False}
        sent = []

        def watched(r):
            fulfill_json(r, paginated([] if state["cleared"] else [MOCK_WATCHED_ITEM]))

        def clear(r):
            sent.append(r.request.post_data_json)
            state["cleared"] = True
            fulfill_json(r, CLEARED)

        authed_page.route("**/api/watched/**", watched)
        authed_page.route("**/api/auth/clear-library/**", clear)
        authed_page.goto("/watched")
        expect(authed_page.get_by_text("Fight Club").first).to_be_visible(timeout=8_000)

        open_profile_modal(authed_page)
        open_danger_tab(authed_page)
        confirm_clear(authed_page)
        expect(authed_page.get_by_text("Library cleared: removed 1 watched.")).to_be_visible(timeout=5_000)
        assert sent == [{"password": "correct-horse"}]
        close_profile_modal(authed_page)
        expect(authed_page.get_by_text("Nothing marked as watched yet", exact=False)).to_be_visible(timeout=5_000)

    def test_refused_clear_shows_the_error(self, authed_page: Page):
        authed_page.route(
            "**/api/auth/clear-library/**",
            lambda r: r.fulfill(status=400, content_type="application/json", body=json.dumps({"detail": "Incorrect password."})),
        )
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        open_danger_tab(authed_page)
        confirm_clear(authed_page)
        expect(authed_page.get_by_text("Incorrect password.")).to_be_visible(timeout=5_000)
        expect(authed_page.locator(".ant-modal").get_by_label("Password to clear your library")).to_have_value("")


# --- tmdb-connection-health ----------------------------------------------------

class TestTmdbNeedsReconnect:
    def test_marked_connection_offers_reconnect_and_disconnect(self, authed_page: Page):
        goto_movies(authed_page)
        authed_page.route(
            "**/api/tmdb-auth/status/**",
            lambda r: fulfill_json(r, {"connected": True, "needsReconnect": True}),
        )
        authed_page.locator(".ant-avatar").first.click()
        expect(authed_page.locator(".ant-modal")).to_be_visible(timeout=5_000)
        open_data_tab(authed_page)
        modal = authed_page.locator(".ant-modal")
        expect(modal.get_by_text("Needs reconnecting")).to_be_visible(timeout=5_000)
        expect(modal.get_by_text("new ratings aren't reaching your TMDB account", exact=False)).to_be_visible()
        expect(modal.get_by_role("button", name="Reconnect TMDB")).to_be_enabled()
        expect(modal.get_by_role("button", name="Disconnect")).to_be_enabled()
        expect(modal.get_by_text("Connected", exact=True)).to_have_count(0)


# --- signed-in-devices ---------------------------------------------------------

MOCK_SESSION_LAPTOP = {
    "id": "aaa", "device": "Chrome on Windows", "signedInAt": "2026-12-01T10:00:00+00:00",
    "lastActiveAt": "2026-12-08T09:00:00+00:00", "current": True,
}
MOCK_SESSION_PHONE = {
    "id": "bbb", "device": "Safari on iOS", "signedInAt": "2026-11-20T10:00:00+00:00",
    "lastActiveAt": "2026-12-07T09:00:00+00:00", "current": False,
}


class TestDevicesTab:
    def test_lists_devices_and_a_confirmed_sign_out_reloads(self, authed_page: Page):
        goto_movies(authed_page)
        authed_page.route(
            "**/api/tmdb-auth/status/**",
            lambda r: fulfill_json(r, {"connected": False, "needsReconnect": False}),
        )
        state = {"sessions": [MOCK_SESSION_LAPTOP, MOCK_SESSION_PHONE], "ended": []}

        def sessions_route(r):
            if r.request.method == "DELETE":
                state["ended"].append(r.request.url)
                state["sessions"] = [MOCK_SESSION_LAPTOP]
                r.fulfill(status=204)
            else:
                fulfill_json(r, {"sessions": state["sessions"]})

        authed_page.route("**/api/auth/sessions/**", sessions_route)
        authed_page.locator(".ant-avatar").first.click()
        modal = authed_page.locator(".ant-modal")
        expect(modal).to_be_visible(timeout=5_000)
        modal.get_by_role("tab", name="Devices").click()

        devices = modal.get_by_role("list", name="Signed-in devices")
        expect(devices.get_by_role("listitem")).to_have_count(2, timeout=5_000)
        expect(devices.get_by_text("This device")).to_be_visible()
        expect(modal.get_by_text("up to an hour", exact=False)).to_be_visible()

        modal.get_by_role("button", name="Sign out Safari on iOS").click()
        authed_page.locator(".ant-popconfirm").get_by_role("button", name="Sign out", exact=True).click()
        expect(authed_page.locator(".ant-message-notice-content")).to_contain_text(
            "Signed out Safari on iOS.", timeout=5_000
        )
        expect(devices.get_by_role("listitem")).to_have_count(1)
        assert len(state["ended"]) == 1 and state["ended"][0].endswith("/api/auth/sessions/bbb/")


# --- tmdb-library-import -------------------------------------------------------

MOCK_TMDB_LIBRARY = {
    "rated_movies": [
        {"mediaId": 550, "mediaType": "movie", "title": "Fight Club", "posterPath": "/fc.jpg",
         "voteAverage": 8.4, "userRating": 9},
        {"mediaId": 603, "mediaType": "movie", "title": "The Matrix", "posterPath": "/mx.jpg",
         "voteAverage": 8.2, "userRating": 8.5},
    ],
    "rated_tv": [
        {"mediaId": 1396, "mediaType": "tv", "title": "Breaking Bad", "posterPath": "/bb.jpg",
         "voteAverage": 8.9, "userRating": 10},
    ],
    "watchlist_movies": [
        {"mediaId": 27205, "mediaType": "movie", "title": "Inception", "posterPath": "/in.jpg", "voteAverage": 8.4},
    ],
    "watchlist_tv": [],
}


def mock_tmdb_library(page: Page) -> dict:
    """Library pages (one per kind) and the two bulk endpoints; returns what was posted."""
    posted = {"ratings": [], "watchlist": []}

    def library(r):
        kind = re.search(r"[?&]kind=(\w+)", r.request.url).group(1)
        fulfill_json(r, {"page": 1, "totalPages": 1, "items": MOCK_TMDB_LIBRARY[kind]})

    def bulk(name):
        def handler(r):
            entries = json.loads(r.request.post_data)["entries"]
            posted[name].extend(entries)
            fulfill_json(r, {"added": len(entries), "skipped": 0, "ignored": 0, "overLimit": 0})
        return handler

    page.route("**/api/tmdb-auth/library/**", library)
    page.route("**/api/ratings/bulk/**", bulk("ratings"))
    page.route("**/api/watchlist/bulk/**", bulk("watchlist"))
    return posted


class TestTmdbLibraryImport:
    def test_import_from_edit_profile_adds_ratings_and_watchlist(self, authed_page: Page):
        goto_movies(authed_page)
        authed_page.route(
            "**/api/tmdb-auth/status/**",
            lambda r: fulfill_json(r, {"connected": True, "needsReconnect": False}),
        )
        posted = mock_tmdb_library(authed_page)
        authed_page.locator(".ant-avatar").first.click()
        expect(authed_page.locator(".ant-modal")).to_be_visible(timeout=5_000)
        open_data_tab(authed_page)
        authed_page.get_by_role("button", name="Import from TMDB").click()

        dialog = authed_page.get_by_role("dialog", name="Import from TMDB")
        dialog.get_by_role("button", name="Read my TMDB library").click()
        # One page a second across the four kinds.
        expect(dialog.get_by_text("3 ratings and 1 watchlist title", exact=True)).to_be_visible(timeout=15_000)
        assert posted == {"ratings": [], "watchlist": []}, "nothing is written before confirming"

        dialog.get_by_role("button", name="Import 4 titles").click()
        expect(authed_page.locator(".ant-message-notice-content")).to_contain_text(
            "Import complete. Ratings: 3 added, 0 already rated. Watchlist: 1 added, 0 already on it.",
            timeout=8_000,
        )
        expect(dialog).not_to_be_visible()
        assert [e["mediaId"] for e in posted["ratings"]] == [550, 603, 1396]
        assert [e["userRating"] for e in posted["ratings"]] == [9, 8.5, 10]
        assert [e["mediaId"] for e in posted["watchlist"]] == [27205]

    def test_import_is_offered_once_after_connecting(self, authed_page: Page):
        mock_tmdb_movies(authed_page)
        posted = mock_tmdb_library(authed_page)
        authed_page.route("**/api/tmdb-auth/create-session/**", lambda r: fulfill_json(r, {"connected": True}))
        authed_page.goto("/tmdb-callback?request_token=tok&approved=true")

        dialog = authed_page.get_by_role("dialog", name="Import from TMDB")
        expect(dialog).to_be_visible(timeout=10_000)
        expect(authed_page).to_have_url(re.compile(r"/movies$"))
        dialog.get_by_role("button", name="Not now").click()
        expect(dialog).not_to_be_visible()
        assert posted == {"ratings": [], "watchlist": []}

        # Consumed: a reload of the page it landed on doesn't offer it again.
        authed_page.reload()
        expect(authed_page.get_by_role("article").first).to_be_visible(timeout=10_000)
        expect(authed_page.get_by_role("dialog", name="Import from TMDB")).to_have_count(0)


# --- verify-email --------------------------------------------------------------

class TestEmailVerificationTag:
    def test_unverified_address_can_be_sent_the_link_again(self, authed_page: Page):
        goto_movies(authed_page)
        sent = []

        def send(r):
            sent.append(r.request.method)
            fulfill_json(r, {"detail": "Confirmation link sent."})

        authed_page.route("**/api/auth/verify-email/send/", send)
        open_profile_modal(authed_page)
        modal = authed_page.locator(".ant-modal")
        expect(modal.get_by_text("Unverified", exact=True)).to_be_visible()
        modal.get_by_role("button", name="Send confirmation link again").click()
        expect(authed_page.locator(".ant-message-notice-content")).to_contain_text(
            "Confirmation link sent. Check your inbox.", timeout=5_000
        )
        assert sent == ["POST"]

    def test_verified_address_shows_verified(self, authed_page: Page):
        # The app reads its user from storage: seed a verified one.
        authed_page.add_init_script(
            "localStorage.setItem('cinedb_user', JSON.stringify(%s))"
            % json.dumps({**MOCK_USER, "email_verified": True})
        )
        goto_movies(authed_page)
        open_profile_modal(authed_page)
        modal = authed_page.locator(".ant-modal")
        expect(modal.get_by_text("Verified", exact=True)).to_be_visible()
        expect(modal.get_by_role("button", name="Send confirmation link again")).to_have_count(0)
