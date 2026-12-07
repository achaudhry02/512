import { expect, test } from "@playwright/test";

test("demo researcher can analyze a labeled product and calculate profit", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Open the demo" }).click();
  await page.getByTestId("demo-login").click();
  await expect(page.getByText("DEMO DATA")).toBeVisible();
  await page.goto("/analyzer");
  await page.getByTestId("analyze").click();
  await expect(page.getByTestId("score")).toContainText("Demo scenario only");
  await page.goto("/profit");
  await expect(page.getByTestId("profit-net")).not.toContainText("Unknown");
  await page.goto("/history");
  await expect(page.getByTestId("history-empty")).toContainText("does not invent");
});
