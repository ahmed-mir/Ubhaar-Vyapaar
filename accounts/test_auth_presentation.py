import re

from django.test import TestCase
from django.urls import reverse
from django.contrib.auth import get_user_model
from marketplace.models import ManufacturerProfile


class AuthPresentationTests(TestCase):
    def test_registration_autocomplete_hints_and_consent_are_present(self):
        for route in ("register", "register_manufacturer"):
            with self.subTest(route=route):
                response = self.client.get(reverse(route))
                self.assertContains(response, 'autocomplete="username"')
                self.assertContains(response, 'autocomplete="email"')
                self.assertContains(response, 'type="tel"')
                self.assertContains(response, 'inputmode="numeric"')
                self.assertContains(response, 'autocomplete="tel-national"')
                self.assertContains(response, 'maxlength="10"')
                self.assertContains(response, 'pattern="[0-9]{10}"')
                self.assertContains(response, 'class="phone-country-prefix"')
                self.assertContains(response, "+91")
                self.assertNotContains(response, "Contact details")
                self.assertNotContains(response, "<legend>Contact</legend>")
                self.assertNotContains(response, "Optional. Enter your 10-digit mobile number.")
                self.assertContains(response, 'autocomplete="new-password"')
                self.assertContains(response, "All fields are required unless marked Optional.")
                self.assertContains(response, 'class="account-field-optionality">Optional</span>')
                self.assertContains(response, "At least 8 characters")
                self.assertContains(response, "At least 1 symbol (e.g. @ # $ &amp; !)")
                self.assertContains(response, "Not entirely numeric")
                self.assertContains(
                    response,
                    "Must not be similar to your email address or username",
                )
                self.assertContains(response, "Final password validation happens when you submit.")
                self.assertNotContains(response, "Must not be too common")
                self.assertContains(response, 'data-password-requirements')
                self.assertContains(response, 'data-password-match')
                self.assertContains(
                    response,
                    "Enter both passwords to check that they match.",
                )
                self.assertContains(
                    response,
                    'aria-describedby="id_password2_helptext id_password2_match"',
                )
                self.assertContains(response, 'name="legal_acknowledgement"')
                self.assertNotContains(response, 'name="legal_acknowledgement" checked')

    def test_login_has_current_password_autocomplete(self):
        response = self.client.get(reverse("login"))

        self.assertContains(response, 'class="styled-form auth-form login-form"')
        self.assertContains(response, 'autocomplete="username"')
        self.assertContains(response, 'autocomplete="current-password"')
        self.assertContains(response, "Use your email address or username.")
        self.assertContains(response, "Phone sign-in is not available.")
        self.assertContains(response, reverse("password_reset"))
        self.assertContains(response, 'class="password-input-shell"')
        self.assertNotContains(response, 'data-password-requirements')

        response = self.client.post(
            reverse("login"),
            {"username": "unknown-user", "password": "wrong-password"},
        )
        self.assertContains(response, 'class="form-error-summary" role="alert"')

    def test_password_change_requires_login(self):
        response = self.client.get(reverse("password_change"))
        self.assertRedirects(response, reverse("login") + "?next=" + reverse("password_change"))

    def test_password_change_preserves_authenticated_session(self):
        user = get_user_model().objects.create_user(username="change-test", password="OldPass-strong-42!")
        self.client.force_login(user)
        response = self.client.post(reverse("password_change"), {
            "old_password": "OldPass-strong-42!",
            "new_password1": "NewPass-strong-73!",
            "new_password2": "NewPass-strong-73!",
        })
        self.assertRedirects(response, reverse("password_change_done"))
        user.refresh_from_db()
        self.assertTrue(user.check_password("NewPass-strong-73!"))
        self.assertEqual(int(self.client.session["_auth_user_id"]), user.pk)


class AccountMenuPresentationTests(TestCase):
    def test_current_navigation_is_unique_and_covers_account_shortcuts(self):
        client = self.client
        buyer = get_user_model().objects.create_user(
            username="aria-current-buyer",
            password="StrongPass123!",
            role="BUYER",
        )
        client.force_login(buyer)

        for route in ("buyer_dashboard", "saved_listings", "password_change", "privacy_settings"):
            with self.subTest(route=route):
                response = client.get(reverse(route))
                navigation = response.content.decode().split(
                    '<nav id="site-navigation"', 1
                )[1].split("</nav>", 1)[0]
                current_items = re.findall(
                    r'<a\b[^>]*aria-current="page"[^>]*>', navigation
                )
                self.assertEqual(len(current_items), 1)
                if route == "saved_listings":
                    self.assertIn(
                        'class="account-menu-item account-menu-item-active"',
                        navigation,
                    )
                if route == "password_change":
                    self.assertRegex(navigation, r'Change password\s*</a>')

        client.logout()
        for route in ("login", "get_started"):
            response = client.get(reverse(route))
            navigation = response.content.decode().split(
                '<nav id="site-navigation"', 1
            )[1].split("</nav>", 1)[0]
            self.assertEqual(
                len(re.findall(r'<a\b[^>]*aria-current="page"[^>]*>', navigation)),
                1,
            )

    def test_manufacturer_navigation_current_state_is_not_duplicated(self):
        manufacturer = get_user_model().objects.create_user(
            username="aria-current-maker",
            password="StrongPass123!",
            role="MANUFACTURER",
        )
        ManufacturerProfile.objects.create(
            user=manufacturer,
            business_name="ARIA Current Works",
            city="Pune",
            state="Maharashtra",
        )
        self.client.force_login(manufacturer)

        for route in ("manufacturer_dashboard", "my_listings", "manufacturer_orders"):
            with self.subTest(route=route):
                response = self.client.get(reverse(route))
                navigation = response.content.decode().split(
                    '<nav id="site-navigation"', 1
                )[1].split("</nav>", 1)[0]
                current_items = re.findall(
                    r'<a\b[^>]*aria-current="page"[^>]*>', navigation
                )
                self.assertEqual(len(current_items), 1)

    def test_buyer_account_menu_shows_identity_role_and_buyer_destinations(self):
        user = get_user_model().objects.create_user(
            username="buyer-menu-user",
            first_name="Ahmed",
            password="StrongPass123!",
            role="BUYER",
        )
        self.client.force_login(user)

        response = self.client.get(reverse("marketplace"))

        self.assertContains(response, 'data-account-menu-trigger')
        self.assertContains(response, "Ahmed")
        self.assertContains(response, "Buyer")
        self.assertContains(response, reverse("buyer_dashboard"))
        self.assertContains(response, reverse("saved_listings"))
        self.assertContains(response, reverse("password_change"))
        self.assertContains(response, 'action="/accounts/logout/"')
        self.assertContains(response, 'method="post"')
        self.assertContains(response, 'name="csrfmiddlewaretoken"')

    def test_manufacturer_account_menu_shows_identity_role_and_listing_destination(self):
        user = get_user_model().objects.create_user(
            username="manufacturer-menu-user",
            first_name="Aarav Works",
            password="StrongPass123!",
            role="MANUFACTURER",
        )
        self.client.force_login(user)

        response = self.client.get(reverse("marketplace"))

        self.assertContains(response, "Aarav Works")
        self.assertContains(response, "Manufacturer")
        self.assertContains(response, reverse("manufacturer_dashboard"))
        self.assertContains(response, reverse("my_listings"))
        self.assertContains(response, reverse("password_change"))

    def test_anonymous_navigation_does_not_render_account_menu(self):
        response = self.client.get(reverse("marketplace"))

        self.assertNotContains(response, 'class="account-menu"')
        self.assertContains(response, reverse("login"))

    def test_logout_remains_post_only(self):
        user = get_user_model().objects.create_user(
            username="secure-logout-menu-user",
            password="StrongPass123!",
            role="BUYER",
        )
        self.client.force_login(user)

        response = self.client.get(reverse("logout"))

        self.assertEqual(response.status_code, 405)
        self.assertEqual(self.client.session.get("_auth_user_id"), str(user.pk))
