import { expect, test } from "@playwright/test";

test("the web app serves its project landing page", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Knowledge Capture Platform" })
  ).toBeVisible();
});
