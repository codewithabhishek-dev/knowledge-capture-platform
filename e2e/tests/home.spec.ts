import { expect, test } from "@playwright/test";

test("the web app serves its project landing page", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Keep the good bits." })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /get started with knowledge capture/i })).toHaveAttribute(
    "href",
    "/auth/register"
  );
});
