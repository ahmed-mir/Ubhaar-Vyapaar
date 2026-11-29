const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

test.describe("accessibility and keyboard UX", () => {
  test("mobile navigation opens, closes, and returns focus with keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/");

    const toggle = page.locator(".nav-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAccessibleName(/open main navigation/i);
    const toggleBox = await toggle.boundingBox();
    expect(toggleBox.height).toBeGreaterThanOrEqual(44);
    expect(toggleBox.width).toBeGreaterThanOrEqual(44);
    await toggle.focus();
    await page.keyboard.press("Enter");

    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName(/close main navigation/i);
    await expect(page.getByRole("navigation", { name: /main navigation/i })).toBeVisible();
    const nav = page.locator("#site-navigation");
    await expect(nav).not.toHaveJSProperty("inert", true);
    expect(await nav.evaluate((element) => getComputedStyle(element).backgroundColor)).toMatch(/^rgb\(/);
    const screenshotDir = path.join(process.cwd(), "phase8h-screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, "mobile-navigation-open-390.png"), fullPage: true });

    await page.keyboard.press("Escape");

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAccessibleName(/open main navigation/i);
    await expect(toggle).toBeFocused();
    await expect(nav).toHaveJSProperty("inert", true);
  });

  test("cookie confirmation is in the signup flow and dismissible by keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/accounts/register/");

    await page.getByRole("button", { name: /reject analytics/i }).click();
    const confirmation = page.locator("#cookie-preference-status");
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toHaveClass(/cookie-preference-toast--inline/);
    expect(await confirmation.evaluate((element) => getComputedStyle(element).position)).toBe("static");

    const overlapsForm = await page.evaluate(() => {
      const status = document.querySelector("#cookie-preference-status").getBoundingClientRect();
      const form = document.querySelector("form.auth-form").getBoundingClientRect();
      return status.bottom > form.top && status.top < form.bottom;
    });
    expect(overlapsForm).toBe(false);

    const screenshotDir = path.join(process.cwd(), "phase8h-screenshots");
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, "cookie-confirmation-390.png"), fullPage: true });

    const dismiss = confirmation.getByRole("button", { name: /dismiss cookie confirmation/i });
    await dismiss.focus();
    await page.keyboard.press("Enter");
    await expect(confirmation).toBeHidden();
  });

  test("first-visit cookie choices stay in flow without covering marketplace controls", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/marketplace/");

    const consent = page.locator("[data-cookie-consent]");
    await expect(consent).toBeVisible();
    await expect(consent).toHaveClass(/cookie-consent--inline/);
    expect(await consent.evaluate((element) => getComputedStyle(element).position)).toBe("static");

    const overlapsContent = await page.evaluate(() => {
      const banner = document.querySelector("[data-cookie-consent]").getBoundingClientRect();
      const selectors = [
        ".marketplace-heading",
        ".marketplace-search-control button",
        ".marketplace-category-shortcuts",
        "#sort",
        ".listing-spec-row"
      ];
      return selectors.some((selector) => {
        const target = document.querySelector(selector);
        if (!target) return false;
        const rect = target.getBoundingClientRect();
        return banner.left < rect.right && banner.right > rect.left && banner.top < rect.bottom && banner.bottom > rect.top;
      });
    });
    expect(overlapsContent).toBe(false);

    await page.goto("/");
    await expect(page.locator("[data-cookie-consent]")).toBeVisible();
    const overlapsHeroAction = await page.evaluate(() => {
      const banner = document.querySelector("[data-cookie-consent]").getBoundingClientRect();
      const action = document.querySelector(".landing-hero .button");
      if (!action) return false;
      const rect = action.getBoundingClientRect();
      return banner.left < rect.right && banner.right > rect.left && banner.top < rect.bottom && banner.bottom > rect.top;
    });
    expect(overlapsHeroAction).toBe(false);
  });

  test("first-visit cookie choices do not cover signup password controls", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/accounts/register/");

    const consent = page.locator("[data-cookie-consent]");
    await expect(consent).toBeVisible();
    const overlapsPasswordControls = await page.evaluate(() => {
      const banner = document.querySelector("[data-cookie-consent]").getBoundingClientRect();
      const targets = document.querySelectorAll(".password-visibility-toggle, .password-requirements, .auth-form button[type='submit']");
      return [...targets].some((target) => {
        const rect = target.getBoundingClientRect();
        return banner.left < rect.right && banner.right > rect.left && banner.top < rect.bottom && banner.bottom > rect.top;
      });
    });
    expect(overlapsPasswordControls).toBe(false);
  });

  test("registration errors are associated with invalid fields", async ({ page }) => {
    await page.goto("/accounts/register/");
    await page.getByRole("button", { name: /create buyer account/i }).click();

    const username = page.locator("[name='username']");
    await expect(username).toHaveAttribute("aria-invalid", "true");
    await expect(username).toHaveAttribute("aria-describedby", /id_username_error/);
    await expect(page.locator("#id_username_error")).toHaveCount(1);
    await expect(page.locator("#id_username_error")).toBeVisible();
    await expect(page.locator("[data-form-error-summary]")).toBeFocused();
    await expect(page.locator("[data-form-error-summary] a[href='#id_username']")).toBeVisible();
  });

  test("current marketplace navigation is identified once", async ({ page }) => {
    await page.goto("/marketplace/");
    const currentLinks = page.locator("#site-navigation [aria-current='page']");
    await expect(currentLinks).toHaveCount(1);
    await expect(currentLinks).toHaveAttribute("href", "/marketplace/");
  });

  test("marketplace zero results explain filters and offer recovery actions", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/marketplace/?q=phase8b-no-matching-capacity-unique");
    await expect(page.getByRole("heading", { name: /no matching manufacturing capacity found/i })).toBeVisible();
    await expect(page.getByText(/no results for/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /clear filters/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /browse all listings/i })).toBeVisible();
    await expect(page.getByLabel("Search capacity")).toHaveValue("phase8b-no-matching-capacity-unique");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test("control boundary contrast exceeds three to one and prose links are underlined", async ({ page }) => {
    await page.goto("/contact/");
    const results = await page.evaluate(() => {
      const parse = (value) => {
        const match = value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        return match[1].split(",").slice(0, 3).map((channel) => Number.parseFloat(channel.trim()));
      };
      const luminance = (rgb) => {
        const values = rgb.map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
      };
      const border = parse(getComputedStyle(document.querySelector("#id_name")).borderTopColor);
      const background = parse(getComputedStyle(document.querySelector("#id_name")).backgroundColor);
      const first = luminance(border);
      const second = luminance(background);
      return {
        ratio: (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05),
        linkDecoration: getComputedStyle(document.querySelector(".contact-privacy-note a")).textDecorationLine
      };
    });
    expect(results.ratio).toBeGreaterThanOrEqual(3);
    expect(results.linkDecoration).toContain("underline");

    await page.goto("/marketplace/");
    const placeholderRatio = await page.evaluate(() => {
      const parse = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number);
      const luminance = (rgb) => {
        const values = rgb.map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
      };
      const input = document.querySelector(".marketplace-search-control input");
      const foreground = luminance(parse(getComputedStyle(input, "::placeholder").color));
      const background = luminance(parse(getComputedStyle(input).backgroundColor));
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    });
    expect(placeholderRatio).toBeGreaterThanOrEqual(4.5);

    const mutedTextRatios = await page.evaluate(() => {
      const parse = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number);
      const luminance = (rgb) => {
        const values = rgb.map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
      };
      const backgroundFor = (element) => {
        for (let current = element; current; current = current.parentElement) {
          const color = getComputedStyle(current).backgroundColor;
          if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color;
        }
        return getComputedStyle(document.body).backgroundColor;
      };
      return [".listing-spec-maker", ".listing-process", ".listing-spec-values dt"]
        .map((selector) => document.querySelector(selector))
        .filter(Boolean)
        .map((element) => {
          const foreground = luminance(parse(getComputedStyle(element).color));
          const background = luminance(parse(backgroundFor(element)));
          return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        });
    });
    expect(mutedTextRatios.length).toBe(3);
    for (const ratio of mutedTextRatios) expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  test("form focus, invalid, and disabled states remain visually distinct", async ({ page }) => {
    await page.goto("/contact/");
    // The contact email is intentionally disabled for this visitor; exercise
    // state changes on an editable control so the invalid-state assertion is meaningful.
    const name = page.getByLabel(/^Name:?$/);
    const normalBorder = await name.evaluate((element) => getComputedStyle(element).borderTopColor);
    await name.focus();
    const focusState = await name.evaluate((element) => {
      const style = getComputedStyle(element);
      return { border: style.borderTopColor, outlineWidth: style.outlineWidth, outlineStyle: style.outlineStyle };
    });
    await name.evaluate((element) => element.setAttribute("aria-invalid", "true"));
    const invalidBorder = await name.evaluate((element) => getComputedStyle(element).borderTopColor);
    await name.evaluate((element) => {
      element.removeAttribute("aria-invalid");
      element.disabled = true;
    });
    const disabled = await name.evaluate((element) => ({
      cursor: getComputedStyle(element).cursor,
      background: getComputedStyle(element).backgroundColor
    }));

    expect(focusState.outlineStyle).toBe("solid");
    expect(Number.parseFloat(focusState.outlineWidth)).toBeGreaterThanOrEqual(3);
    expect(invalidBorder).not.toBe(normalBorder);
    expect(disabled.cursor).toBe("not-allowed");
    expect(disabled.background).not.toBe("rgb(255, 255, 255)");
  });

  test("cookie choice confirmation reports analytics state", async ({ page }) => {
    await page.goto("/");
    const reject = page.getByRole("button", { name: /reject analytics/i });
    if (await reject.isVisible()) await reject.click();
    await expect(page.locator("#cookie-preference-status")).toContainText("Analytics cookies are off.");
    await expect(page.locator("#cookie-preference-status")).toContainText("Necessary cookies remain on.");
    expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");
  });

  test("Django messages can be dismissed by keyboard-accessible control", async ({ page }) => {
    await page.goto("/contact/");
    await page.evaluate(() => {
      const container = document.createElement("div");
      container.className = "messages";
      container.innerHTML = '<p class="message success" role="status" aria-live="polite">Saved successfully.<button class="message-dismiss" type="button" data-dismiss-message aria-label="Dismiss message"><span aria-hidden="true">×</span></button></p>';
      document.querySelector("main").prepend(container);
    });
    const dismiss = page.getByRole("button", { name: "Dismiss message" });
    const box = await dismiss.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await dismiss.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".messages .message")).toHaveCount(0);
  });

  test("skip link moves keyboard users to main content", async ({ page }) => {
    await page.goto("/");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /skip to main content/i })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("cookie preferences dialog is named and Escape returns focus", async ({ page }) => {
    await page.goto("/");

    const banner = page.locator("[data-cookie-consent]");
    const rejectCookies = page.getByRole("button", { name: /reject analytics/i });
    if (await rejectCookies.isVisible()) await rejectCookies.click();

    const settings = page.getByRole("button", { name: /cookie settings/i });
    await settings.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", { name: "Cookie choices" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "false");
    await page.keyboard.press("Escape");

    await expect(banner).toBeHidden();
    await expect(settings).toBeFocused();
  });

  test("page landmarks and authentication controls have accessible names", async ({ page }) => {
    await page.goto("/accounts/login/");

    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByLabel(/email or username/i)).toBeVisible();
    await expect(page.getByLabel(/^password:?$/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /show password/i })).toBeVisible();
  });

  test("public and login pages expose one main landmark and one primary heading", async ({ page }) => {
    for (const path of ["/", "/marketplace/", "/about/", "/faq/", "/contact/", "/accounts/login/"]) {
      await page.goto(path);
      await expect(page.locator("main")).toHaveCount(1, { timeout: 15000 });
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1, { timeout: 15000 });
      const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((headings) =>
        headings.filter((heading) => heading.getClientRects().length)
          .map((heading) => Number(heading.tagName.slice(1)))
      );
      for (let index = 1; index < levels.length; index += 1) {
        expect(levels[index], `${path} heading order`).toBeLessThanOrEqual(levels[index - 1] + 1);
      }
    }
  });

  test("representative pages reflow at a 200-percent-equivalent 640px viewport", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 900 });
    for (const path of ["/", "/marketplace/", "/accounts/login/", "/accounts/register/", "/accounts/register/manufacturer/", "/contact/"]) {
      await page.goto(path);
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth
      }));
      expect(dimensions.document, `${path} at 640 CSS px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    }
  });

  test("key text and focus colors meet contrast targets", async ({ page }) => {
    await page.goto("/");
    const results = await page.evaluate(() => {
      const parse = (value) => {
        const hex = value.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i);
        if (hex) {
          const expanded = hex[1].length === 3 ? hex[1].split("").map((part) => part + part).join("") : hex[1];
          return { rgb: [0, 2, 4].map((index) => Number.parseInt(expanded.slice(index, index + 2), 16)), alpha: 1 };
        }
        const match = value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const channels = match[1].split(",").map((channel) => Number.parseFloat(channel.trim()));
        return { rgb: channels.slice(0, 3), alpha: channels.length === 4 ? channels[3] : 1 };
      };
      const luminance = (rgb) => {
        const channels = rgb.map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const ratio = (foreground, background) => {
        const first = luminance(foreground);
        const second = luminance(background);
        return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
      };
      const backgroundFor = (element) => {
        for (let current = element; current; current = current.parentElement) {
          const color = parse(getComputedStyle(current).backgroundColor);
          if (color && color.alpha > 0.99) return color.rgb;
        }
        return [255, 255, 255];
      };
      const pairs = [
        ["body copy", document.body],
        ["homepage explanatory copy", document.querySelector(".landing-lede")],
        ["primary action", document.querySelector(".button-primary")],
        ["sample state", document.querySelector(".landing-sample-label")],
        ["footer support link", document.querySelector("footer a")]
      ].filter(([, element]) => element);
      const disabled = document.createElement("span");
      disabled.className = "button button-disabled";
      disabled.setAttribute("aria-disabled", "true");
      disabled.textContent = "Unavailable";
      document.body.appendChild(disabled);
      pairs.push(["disabled state", disabled]);

      [
        ["success feedback", "message success", "Saved successfully."],
        ["warning feedback", "message warning", "Review this update."],
        ["error feedback", "message error", "Please review this error."]
      ].forEach(([label, className, message]) => {
        const feedback = document.createElement("p");
        feedback.className = className;
        feedback.textContent = message;
        document.body.appendChild(feedback);
        pairs.push([label, feedback]);
      });

      const measured = pairs.map(([label, element]) => {
        const style = getComputedStyle(element);
        const foreground = parse(style.color);
        const background = backgroundFor(element);
        return { label, ratio: foreground ? ratio(foreground.rgb, background) : 0, fontSize: style.fontSize };
      });
      const focusColor = parse(getComputedStyle(document.documentElement).getPropertyValue("--brand-500").trim());
      measured.push({ label: "focus ring on white", ratio: focusColor ? ratio(focusColor.rgb, [255, 255, 255]) : 0, fontSize: "3px" });
      return measured;
    });

    expect(results.length).toBeGreaterThanOrEqual(5);
    for (const result of results) {
      expect(result.ratio, `${result.label} contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("legal contents disclosure and anchors work with keyboard on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 850 });
    await page.goto("/terms/");

    const rejectCookies = page.getByRole("button", { name: /reject analytics/i });
    if (await rejectCookies.isVisible()) await rejectCookies.click();

    const contents = page.locator(".legal-page-toc-mobile");
    const summary = contents.locator("summary");
    await expect(summary).toBeVisible();
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(contents).toHaveAttribute("open", "");
    await contents.getByRole("link", { name: "Payments" }).click();
    await expect(page).toHaveURL(/#terms-payments$/);
    await expect(page.locator("#terms-payments")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("FAQ groups and disclosures work with keyboard on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/faq/");

    await expect(page.getByRole("heading", { level: 2, name: "Getting started" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Verification and payments" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: /on this page/i })).toHaveCount(0);

    const paymentSummary = page.getByText("Are payments real?", { exact: true });
    await paymentSummary.focus();
    await page.keyboard.press("Enter");
    await expect(paymentSummary.locator("xpath=.." )).toHaveAttribute("open", "");
    await expect(page.getByText(/Razorpay Test Mode/i)).toBeVisible();
    await page.keyboard.press("Space");
    await expect(paymentSummary.locator("xpath=.." )).not.toHaveAttribute("open", "");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("marketplace filters, pagination, listing, and manufacturer navigation work by keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/marketplace/");

    const filters = page.locator(".marketplace-filter-disclosure");
    const summary = filters.locator("summary");
    const summaryBox = await summary.boundingBox();
    expect(summaryBox.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(filters).toHaveAttribute("open", "");

    const location = page.getByLabel("Location");
    await location.focus();
    await page.keyboard.type("Pune");
    await filters.getByRole("button", { name: /apply filters/i }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/location=Pune/);

    const removeLocation = page.getByRole("link", { name: /remove location: pune filter/i });
    const removeBox = await removeLocation.boundingBox();
    expect(removeBox.height).toBeGreaterThanOrEqual(44);
    expect(removeBox.width).toBeGreaterThanOrEqual(44);
    await removeLocation.focus();
    await page.keyboard.press("Enter");
    await expect(page).not.toHaveURL(/location=/);

    await page.goto("/marketplace/");
    const next = page.getByRole("link", { name: /next/i });
    const nextBox = await next.boundingBox();
    expect(nextBox.height).toBeGreaterThanOrEqual(44);
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/page=2/);

    const listing = page.locator(".listing-spec-main h3 a").first();
    await listing.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("h1")).toBeVisible();

    const manufacturer = page.locator('a[href*="/manufacturers/"]').first();
    await manufacturer.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/manufacturers\/\d+\//);
  });

  test("reduced motion preference disables reveal dependency", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/marketplace/");

    const hero = page.locator(".marketplace-heading");
    await expect(hero).toBeVisible();
    await expect(hero).toHaveCSS("transform", "none");
  });
});
