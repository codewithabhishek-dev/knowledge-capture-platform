import { expect, test, type Page } from "@playwright/test";

// The preview is sample data rendered by the page itself: no backend or Supabase calls are made.
const previewWindow = (page: Page) =>
  page.getByRole("group", { name: /interactive preview of the capture library/i });

test.describe("landing preview", () => {
  test("shows the real workspace layout with sample data and no issue-tracker concepts", async ({ page }) => {
    await page.goto("/");
    const preview = previewWindow(page);

    await expect(preview.getByRole("navigation", { name: "Preview navigation" })).toBeVisible();
    await expect(preview.getByRole("button", { name: "Dashboard" })).toBeVisible();
    await expect(preview.getByRole("button", { name: /^All Captures/ })).toBeVisible();
    await expect(preview.getByRole("button", { name: /AI Research/ }).first()).toBeVisible();
    await expect(preview.getByRole("button", { name: /Understanding Transformer Architecture/ })).toBeVisible();
    await expect(page.getByText(/interactive preview · sample data/i)).toBeVisible();

    await expect(preview.getByText(/CAP-\d+|assignee|priority|checklist/i)).toHaveCount(0);
  });

  test("selects a capture, filters by workspace and tag, and searches", async ({ page }) => {
    await page.goto("/");
    const preview = previewWindow(page);
    const list = preview.getByRole("region", { name: "Captures" });
    const detail = preview.getByRole("region", { name: "Capture details" });

    await expect(preview).toHaveAttribute("data-hydrated", "true");
    const fastApiCapture = preview.getByRole("button", { name: /FastAPI Dependency Injection/ });
    await fastApiCapture.click();
    await expect(fastApiCapture).toHaveAttribute("aria-pressed", "true");
    await expect(detail.getByRole("heading", { name: "FastAPI Dependency Injection" })).toBeVisible();

    await preview.getByRole("button", { name: /^Backend Engineering/ }).first().click();
    await expect(list.getByRole("heading", { name: "Backend Engineering" })).toBeVisible();
    await expect(list.getByRole("button", { name: /Transformer/ })).toHaveCount(0);

    await preview.getByRole("button", { name: /^All Captures/ }).click();
    await preview.getByRole("button", { name: /^database/ }).first().click();
    await expect(list.getByRole("button", { name: /PostgreSQL Index Optimization/ })).toBeVisible();
    await expect(list.getByRole("button", { name: /Transformer/ })).toHaveCount(0);

    await preview.getByRole("button", { name: /^database/ }).first().click(); // toggle off
    await list.getByPlaceholder("Search captures…").fill("asyncio");
    await expect(list.getByRole("button", { name: /Python Async Programming/ })).toBeVisible();
    await expect(list.getByRole("button", { name: /Transformer/ })).toHaveCount(0);
  });

  test("does not leave the page or call a backend while interacting", async ({ page }) => {
    const apiCalls: string[] = [];
    page.on("request", (request) => {
      if (/supabase\.co|\/api\/v1\//.test(request.url())) apiCalls.push(request.url());
    });
    await page.goto("/");
    await previewWindow(page).getByRole("button", { name: /Python Async Programming/ }).click();

    expect(page.url()).toMatch(/\/$/);
    expect(apiCalls).toEqual([]);
  });
});

test.describe("auth pages reuse the preview", () => {
  test("login shows the sign-in form beside the same preview", async ({ page }) => {
    await page.goto("/auth/login");

    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(previewWindow(page)).toBeVisible();
  });

  test("login reports invalid input without leaving the page", async ({ page }) => {
    await page.goto("/auth/login");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Email").blur();

    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("registration shows the sign-up form beside the same preview", async ({ page }) => {
    await page.goto("/auth/register");

    await expect(page.getByLabel("Full name")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await expect(previewWindow(page)).toBeVisible();
  });
});

test.describe("mobile layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("landing preview fits the viewport and keeps workspace filters reachable", async ({ page }) => {
    await page.goto("/");
    const preview = previewWindow(page);
    await expect(preview).toBeAttached();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // The sidebar is hidden on small screens; the list offers workspace chips instead.
    const filters = preview.getByRole("group", { name: "Filter by workspace" });
    await filters.getByRole("button", { name: "Databases" }).click();
    await expect(preview.getByRole("button", { name: /PostgreSQL Index Optimization/ })).toBeVisible();
  });

  test("login form is usable on a phone", async ({ page }) => {
    await page.goto("/auth/login");

    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
