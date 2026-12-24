import { expect, test } from '@playwright/test'

test.describe('Krikbuzz Live E2E', () => {
  test('E-03: 360px layout has no horizontal scroll and bottom tabs are >= 44px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/live')

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(hasHorizontalScroll).toBe(false)

    // Verify all 5 bottom tabs exist and meet the 44px minimum touch height
    for (const label of ['Live', 'Predict', 'Table', 'Chat', 'Ask']) {
      const tab = page.getByRole('tab', { name: label }).first()
      await expect(tab).toBeVisible()
      const box = await tab.boundingBox()
      expect(box).not.toBeNull()
      expect((box?.height ?? 0) >= 44).toBe(true)
    }

    // Keyboard tab navigation across bottom tabs
    await page.getByRole('tab', { name: 'Live' }).first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: 'Predict' }).first()).toBeFocused()
  })

  test('E-02: offline then online shows Offline state and recovers', async ({ page, context }) => {
    await page.goto('/live')
    await context.setOffline(true)
    await expect(page.getByTestId('connection-status')).toHaveText(/Offline/i)
    await context.setOffline(false)
    await expect(page.getByTestId('connection-status')).toHaveText(/Connected|Connecting|Reconnecting/i)
  })

  test('E-01: auth page shows Continue with Google only', async ({ page }) => {
    await page.goto('/auth')
    const googleControl = page
      .getByTestId('google-signin-container')
      .or(page.getByRole('button', { name: 'Continue with Google' }))
      .first()
    await expect(googleControl).toBeVisible()
    await expect(page.getByLabel('Email')).toHaveCount(0)
    await expect(page.getByLabel('Password')).toHaveCount(0)
  })

  test('E-04: core pages have no horizontal overflow and render real sections', async ({ page }) => {
    test.setTimeout(60_000)
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    for (const path of ['/', '/results', '/upcoming', '/series', '/teams', '/players', '/rankings']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(600)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      )
      expect(overflow, `horizontal overflow on ${path}`).toBe(false)
    }

    // Verify Women's Teams & Women Players UI controls exist
    await page.goto('/teams', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('button', { name: "Women's Teams" })).toBeVisible()

    await page.goto('/players', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('button', { name: 'women' })).toBeVisible()

    await page.goto('/rankings', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('tab', { name: 'Player Rankings' })).toBeVisible()

    // Ensure no React duplicate-key console errors slipped in
    expect(errors.filter((e) => e.includes('same key'))).toEqual([])
  })
})
