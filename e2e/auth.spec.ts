import { test, expect, mockAppApi, MOCK_USER } from "./fixtures";

// Mocks for backend — tests run without a real Django server

test.beforeEach(async ({ page }) => {
  // Block all Django API calls; intercept as needed per test
  await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: { detail: "Unauthorized" } }));
  await page.route("**/api/tmdb/**", (route) => route.fulfill({ json: { results: [], total_pages: 1, total_results: 0 } }));
});

test.describe("Login page", () => {
  test("renders login form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Register" })).toBeVisible();
  });

  for (const theme of ["dark", "light"] as const) {
    test(`shows the CINE DB wordmark and tagline above the form in ${theme} mode (login-page)`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("cinedb_theme", JSON.stringify(t)), theme);
      await page.goto("/login");
      const wordmark = page.getByRole("heading", { level: 1, name: "CINE DB" });
      const tagline = page.getByText("Track what you've watched and find what to watch next.");
      await expect(wordmark).toBeVisible();
      await expect(tagline).toBeVisible();
      const formTop = (await page.getByLabel("Username").boundingBox())!.y;
      expect((await wordmark.boundingBox())!.y).toBeLessThan(formTop);
      expect((await tagline.boundingBox())!.y).toBeLessThan(formTop);
    });
  }

  test("the stage's beam does not animate under reduced motion (login-page)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
    const beam = page.locator(".auth-stage-beam");
    await expect(beam).toBeAttached();
    const style = await beam.evaluate((el) => {
      const s = getComputedStyle(el);
      return { name: s.animationName, opacity: s.opacity, running: el.getAnimations().length };
    });
    expect(style).toEqual({ name: "none", opacity: "1", running: 0 });
  });

  for (const path of ["/register", "/forgot-password", "/reset-password/abc123/token456"]) {
    test(`${path}: the stage's beam does not animate under reduced motion (auth-pages)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      const beam = page.locator(".auth-stage-beam");
      await expect(beam).toBeAttached();
      const style = await beam.evaluate((el) => {
        const s = getComputedStyle(el);
        return { name: s.animationName, opacity: s.opacity, running: el.getAnimations().length };
      });
      expect(style).toEqual({ name: "none", opacity: "1", running: 0 });
    });
  }

  test("the browser tab is titled CINE DB, like the manifest", async ({ page }) => {
    await page.goto("/login");
    // The page adds its own name in front ("Sign In · CINE DB", usePageTitle);
    // the app name, as in the manifest, ends it.
    await expect(page).toHaveTitle(/(^| · )CINE DB$/);
  });

  test("manifest and meta description name CINE DB, with no CRA leftovers (app-identity)", async ({ page, request }) => {
    const manifestRes = await request.get("/manifest.json");
    expect(manifestRes.ok()).toBe(true);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe("CINE DB");
    expect(manifest.short_name).toBe("CINE DB");

    const indexHtml = await (await request.get("/")).text();
    for (const text of [JSON.stringify(manifest), indexHtml]) {
      expect(text).not.toMatch(/create-react-app|React App/i);
    }

    await page.goto("/login");
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(description).toMatch(/movies/i);
    expect(description).toMatch(/TV shows/i);
  });

  test("shows error on invalid credentials", async ({ page }) => {
    // Use 400 not 401: a 401 triggers the JWT refresh interceptor which redirects to /login
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({ status: 400, json: { detail: "Invalid credentials." } })
    );

    await page.goto("/login");
    await page.getByLabel("Username").fill("wronguser");
    await page.getByLabel("Password").fill("wrongpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    // Ant Design message.error renders in a portal — locate by class
    await expect(page.locator(".ant-message-notice-content")).toContainText("Invalid username or password.", { timeout: 8_000 });
  });

  test("keeps username filled in after a failed login", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({ status: 400, json: { detail: "Invalid credentials." } })
    );

    await page.goto("/login");
    await page.getByLabel("Username").fill("wronguser");
    await page.getByLabel("Password").fill("wrongpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page.locator(".ant-message-notice-content")).toContainText("Invalid username or password.", { timeout: 8_000 });
    await expect(page.getByLabel("Username")).toHaveValue("wronguser");
    await expect(page.getByLabel("Password")).toHaveValue("");
    // login-page "Wrong password": focus moves to the emptied password field.
    await expect(page.getByLabel("Password")).toBeFocused();
  });

  test("shows a connection error when the server is unreachable", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) => route.abort("connectionrefused"));

    await page.goto("/login");
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page.locator(".ant-message-notice-content")).toContainText(
      "Can't reach the server. Check your connection and try again.",
      { timeout: 8_000 }
    );
  });

  test("redirects to /movies after successful login", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({
        json: {
          access: "fake-access-token",
          refresh: "fake-refresh-token",
          user: MOCK_USER,
        },
      })
    );
    // The API calls that fire on authenticated load
    await mockAppApi(page);

    await page.goto("/login");
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page).toHaveURL("/home");
  });

  test("shows the rate-limit message on 429", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({ status: 429, json: { detail: "Request was throttled." } })
    );
    await page.goto("/login");
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.locator(".ant-message-notice-content")).toContainText(
      "Too many login attempts. Please wait a moment and try again.",
      { timeout: 8_000 }
    );
  });

  for (const { name, width, height } of [
    { name: "phone", width: 375, height: 740 },
    { name: "desktop", width: 1366, height: 768 },
  ]) {
    test(`a locked username shows the wait and the reset link (${name})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route("**/api/auth/login/", (route) =>
        route.fulfill({
          status: 429,
          headers: { "Retry-After": "2580" },
          json: { detail: "Too many failed login attempts for this account. Try again later." },
        })
      );
      await page.goto("/login");
      await page.getByLabel("Username").fill("testuser");
      await page.getByLabel("Password").fill("testpass");
      await page.getByRole("button", { name: "Sign In" }).click();
      const notice = page.getByRole("alert").filter({ hasText: "Try again in 43 min" });
      await expect(notice).toBeVisible({ timeout: 8_000 });
      const reset = notice.getByRole("link", { name: "Reset your password" });
      await expect(reset).toBeVisible();
      await expect(reset).toHaveAttribute("href", "/forgot-password");
      await expect(page.getByRole("button", { name: "Sign In" })).toBeEnabled();
    });
  }

  test("focuses the username field on load", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Username")).toBeFocused();
  });

  test("submits the trimmed username", async ({ page }) => {
    const bodies: { username: string }[] = [];
    await page.route("**/api/auth/login/", (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill({ status: 400, json: { detail: "Invalid credentials." } });
    });
    await page.goto("/login");
    await page.getByLabel("Username").fill("  testuser  ");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.locator(".ant-message-notice-content")).toBeVisible({ timeout: 8_000 });
    expect(bodies.map((b) => b.username)).toEqual(["testuser"]);
  });

  test("locks the form while the login request is in flight", async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route("**/api/auth/login/", async (route) => {
      await held;
      await route.fulfill({ status: 400, json: { detail: "Invalid credentials." } });
    });
    await page.goto("/login");
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    const submit = page.getByRole("button", { name: "Sign In" });
    await submit.click();

    await expect(page.getByLabel("Username")).toBeDisabled();
    await expect(page.getByLabel("Password")).toBeDisabled();
    await expect(submit).toBeDisabled();

    release();
    await expect(page.locator(".ant-message-notice-content")).toBeVisible({ timeout: 8_000 });
    await expect(page.getByLabel("Username")).toBeEnabled();
    await expect(page.getByLabel("Password")).toBeEnabled();
    await expect(submit).toBeEnabled();
  });

  test("returns to the full original location after login", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({ json: { access: "fake-access-token", refresh: "fake-refresh-token", user: MOCK_USER } })
    );
    await mockAppApi(page);

    await page.goto("/search?q=nolan&tab=people");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page).toHaveURL("/search?q=nolan&tab=people");
    await expect(page.locator(".ant-tabs-tab-active")).toHaveText("People");
    await expect(page.getByText('No people found for "nolan"')).toBeVisible();
  });

  test("signed out, a title shared to the installed app opens after sign-in (installable-app)", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({ json: { access: "fake-access-token", refresh: "fake-refresh-token", user: MOCK_USER } })
    );
    await mockAppApi(page);

    // The share target's address when the sharing app passes only a link.
    await page.goto(`/search?q=&url=${encodeURIComponent("https://www.themoviedb.org/movie/550-fight-club")}`);
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page).toHaveURL("/movie/550");
  });

  test("signed out, an unknown path lands on not-found after sign-in, address kept", async ({ page }) => {
    await page.route("**/api/auth/login/", (route) =>
      route.fulfill({ json: { access: "fake-access-token", refresh: "fake-refresh-token", user: MOCK_USER } })
    );
    await mockAppApi(page);

    await page.goto("/moviez");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("Password").fill("testpass");
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page.getByText("Page not found")).toBeVisible();
    await expect(page).toHaveURL("/moviez");
    await expect(page.getByRole("link", { name: "Go to Movies" })).toHaveAttribute("href", "/movies");
  });

  test("unauthenticated /movies redirects to /login", async ({ page }) => {
    await page.goto("/movies");
    await expect(page).toHaveURL(/\/login/);
  });

  test("unauthenticated /watchlist redirects to /login", async ({ page }) => {
    await page.goto("/watchlist");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("Register page", () => {
  test("renders register form", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByText("Create Account")).toBeVisible();
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    // exact: the register form also has "Confirm Password"
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Register" })).toBeVisible();
  });

  test("shows validation error for short password", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Username").fill("newuser");
    await page.getByLabel("Password", { exact: true }).fill("abc");
    await page.getByRole("button", { name: "Register" }).click();
    await expect(page.getByText("At least 8 characters")).toBeVisible();
  });
});

test.describe("Registration closed (registration-modes)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/auth/config/**", (route) => route.fulfill({ json: { registration: "closed" } }));
  });

  test("sign-in offers no register link", async ({ page }) => {
    const config = page.waitForResponse("**/api/auth/config/**");
    await page.goto("/login");
    await config;
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Register" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();
  });

  test("/register shows the notice and a sign-in link instead of the form", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByText("Registration is closed on this server.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/login");
    await expect(page.getByLabel("Username")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Register" })).toHaveCount(0);
  });
});

test.describe("Forgot password page", () => {
  test("renders forgot password form", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByText("Forgot Password")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send Reset Link" })).toBeVisible();
  });

  test("shows success state after submission", async ({ page }) => {
    await page.route("**/api/auth/password-reset/", (route) =>
      route.fulfill({ json: { detail: "If that email is registered, a reset link has been sent." } })
    );

    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("user@example.com");
    await page.getByRole("button", { name: "Send Reset Link" }).click();

    await expect(page.getByRole("heading", { name: "Check Your Inbox" })).toBeVisible();
  });
});
