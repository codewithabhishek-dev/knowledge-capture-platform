import { expect, test } from "@playwright/test";

test("the web app serves its project landing page", async ({ page }) => {
  await page.goto("/");
  const hero = page.getByRole("region", {
    name: /capture what matters.*keep knowledge within reach/i,
  });

  await expect(
    hero.getByRole("heading", {
      name: /capture what matters.*keep knowledge within reach/i,
    })
  ).toBeVisible();
  await expect(hero.getByRole("link", { name: /get started/i })).toHaveAttribute(
    "href",
    "/auth/register"
  );
});
