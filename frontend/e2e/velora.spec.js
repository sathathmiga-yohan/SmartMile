import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const adminEmail = process.env.VELORA_E2E_ADMIN_EMAIL;
const adminPassword = process.env.VELORA_E2E_ADMIN_PASSWORD;

test.beforeAll(async ({ request }) => {
  const base = process.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
  const response = await request.get(base + "/health");
  expect(response.ok()).toBe(true);
  expect((await response.json()).test_database).toBe(true);
});
const customerPassword = "A disposable browser test password";
const dates = (offset) => {
  const value = new Date();
  value.setUTCDate(value.getUTCDate() + offset);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
};

async function signIn(page, email, password) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
async function confirmDialog(page, action) {
  await page.getByRole("button", { name: action, exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: action, exact: true })
    .click();
}

for (const viewport of [
  { width: 1440, height: 950 },
  { width: 850, height: 1070 },
  { width: 390, height: 844 },
]) {
  test("browse and navigate at " + viewport.width + "px", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        !/status of (401|403)/.test(message.text())
      )
        errors.push(message.text());
    });
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /drive\s*your\s*desire/i }),
    ).toBeVisible();
    if (process.env.VELORA_E2E_SCREENSHOTS)
      await page.screenshot({
        path: "test-results/home-" + viewport.width + ".png",
        animations: "disabled",
      });
    const heroResponse = await page.request.get(
      viewport.width < 740 ? "/images/hero-mobile.webp" : "/images/hero.webp",
    );
    expect(heroResponse.ok()).toBeTruthy();
    if (viewport.width === 1440) {
      const inventory = Array.from(
        { length: 12 },
        (_, index) =>
          "/images/vehicle-" + String(index + 1).padStart(2, "0") + ".webp",
      );
      const photos = await Promise.all(
        [...inventory, "/images/editorial.webp"].map((path) =>
          page.request.get(path),
        ),
      );
      expect(photos.every((response) => response.ok())).toBe(true);
    }
    if (viewport.width < 740) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(
        page.getByRole("navigation", { name: "Main navigation" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Close menu" }).click();
    }
    await page
      .getByRole("link", { name: "Explore Our Fleet", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Our fleet." }),
    ).toBeVisible();
    let filters = page.locator(".filter-panel");
    if (viewport.width < 740) {
      const showFilters = page.getByRole("button", { name: "Show filters" });
      await showFilters.click();
      filters = page.getByRole("dialog", { name: "Filter fleet" });
      await expect(filters).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(filters).toBeHidden();
      await showFilters.click();
    }
    await filters.getByLabel("Brand", { exact: true }).fill("Nissan");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    const vehicle = page
      .getByRole("article")
      .filter({ hasText: "Nissan Leaf" });
    await expect(vehicle).toBeVisible();
    await expect
      .poll(() =>
        vehicle
          .locator("img")
          .evaluate((img) => img.complete && img.naturalWidth > 0),
      )
      .toBe(true);
    await vehicle.getByRole("link", { name: "View details" }).click();
    await expect(
      page.getByRole("heading", { name: "Nissan Leaf" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    if (process.env.VELORA_E2E_SCREENSHOTS)
      await page.screenshot({
        path: "test-results/fleet-" + viewport.width + ".png",
      });
    await page.goto("/account/profile");
    await expect(page).toHaveURL(/\/login\?next=/);
    expect(errors).toEqual([]);
  });
}

test("customer and administrator complete the booking lifecycle", async ({
  page,
  browser,
}) => {
  test.skip(
    !adminEmail || !adminPassword,
    "Configure a disposable test administrator",
  );
  test.setTimeout(60000);
  const adminContext = await browser.newContext();
  try {
    const admin = await adminContext.newPage();
    const unique = randomUUID().slice(0, 8);
    const email = "browser-" + unique + "@example.com";
    const plate = "BROWSER-" + unique;
    const car = "Browser sedan " + unique;
    await signIn(admin, adminEmail, adminPassword);
    await expect(admin).toHaveURL(/\/admin$/);
    await admin.getByRole("link", { name: "Vehicles", exact: true }).click();
    await admin.getByRole("link", { name: "Add vehicle" }).click();
    for (const [label, value] of Object.entries({
      "Vehicle name": car,
      Brand: "Browser QA",
      Model: "Sedan",
      "Registration number": plate,
      Color: "Blue",
      "Manufacturing year": "2024",
      Seats: "5",
      "Mileage (km)": "1000",
      "Daily price (LKR)": "12000.25",
      Description: "Browser test inventory for the dedicated test database.",
    })) {
      await admin.getByLabel(label, { exact: true }).fill(value);
    }
    await admin.getByRole("button", { name: "Save vehicle" }).click();
    await expect(admin).toHaveURL(/\/admin\/vehicles\/\d+$/);
    const id = admin.url().split("/").at(-1);
    const detail =
      "/fleet/" + id + "?start_date=" + dates(0) + "&end_date=" + dates(2);
    await page.goto(detail);
    await page.getByRole("link", { name: "Book now" }).click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.getByLabel("Full name").fill("VELORA Browser QA");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Phone").fill("+94771234567");
    await page.getByLabel("Password", { exact: true }).fill(customerPassword);
    await page.getByLabel("Confirm password").fill(customerPassword);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/account\/book\//);
    await page.getByRole("button", { name: "Send booking request" }).click();
    await expect(
      page.getByRole("heading", { name: /VEL-[0-9A-F]+/ }),
    ).toBeVisible();
    const first = page.url().split("/").at(-1);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Cancel booking" }),
    ).toBeVisible();
    await confirmDialog(page, "Cancel booking");
    await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
    await page.goto(detail);
    await page.getByRole("link", { name: "Book now" }).click();
    await page.getByRole("button", { name: "Send booking request" }).click();
    await expect(
      page.getByRole("heading", { name: /VEL-[0-9A-F]+/ }),
    ).toBeVisible();
    const second = page.url().split("/").at(-1);
    expect(second).not.toBe(first);
    await admin.goto("/admin/bookings/" + second);
    await confirmDialog(admin, "Confirm booking");
    await expect(admin.getByText("Confirmed", { exact: true })).toBeVisible();
    await confirmDialog(admin, "Activate rental");
    await expect(admin.getByText("Active", { exact: true })).toBeVisible();
    await confirmDialog(admin, "Complete rental");
    await expect(admin.getByText("Completed", { exact: true })).toBeVisible();
    await expect(admin.getByText(/24,000\.5/).last()).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/403$/);
    await page.goto("/account");
    await page.getByRole("button", { name: "Log out" }).click();
    await signIn(page, email, customerPassword);
    await expect(page).toHaveURL(/\/account$/);
  } finally {
    await adminContext.close();
  }
});
