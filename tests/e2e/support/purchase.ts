import type { Page } from "@playwright/test";

/** Opens the pop-up and answers up to the price question. */
export async function openAtPrice(page: Page, title = "Lamp"): Promise<void> {
  await page.getByRole("button", { name: "Add a new purchase" }).click();
  await page.getByLabel("What is it?").fill(title);
  await page.getByRole("button", { name: "Continue" }).click();
}

/** Answers every question, stopping before Buy, Skip or Wait. */
export async function fillPurchase(
  page: Page,
  { title, price, tag, date, mood }: { title: string; price: string; tag: string; date?: string; mood?: string },
): Promise<void> {
  const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await openAtPrice(page, title);
  await page.getByLabel(/^Price/).fill(price);
  await press("Continue");
  await press(tag);
  if (date) {
    await press("No, earlier");
    await page.getByLabel("Date").fill(date);
    await press("Continue");
  } else {
    await press("Yes, today");
  }
  if (mood) await press(mood);
  await press("Continue");
}
