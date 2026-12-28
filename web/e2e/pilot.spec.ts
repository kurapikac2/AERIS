import { checkAudit } from './audit'
import { test, expect } from '@playwright/test'
import { randomBytes, createHmac } from 'node:crypto'
import { mkdirSync } from 'node:fs'
function currentCode(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = Array.from(secret)
    .map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0'))
    .join('')
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const digest = createHmac('sha1', key).update(counter).digest()
  return ((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, '0')
}
const url = process.env.AERIS_E2E_URL
const shots = process.env.AERIS_SHOTS || 'test-results/visual'
test('two office workflow on a fresh test database', async ({ browser }) => {
  test.setTimeout(100000)
  if (!url || !/^http:\/\/127\.0\.0\.1:52(2[0-9])$/.test(url))
    throw Error('Set AERIS_E2E_URL to the isolated test instance')
  mkdirSync(shots, { recursive: true })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  const a = await context.newPage()
  const b = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  for (const page of [a, b]) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error') console.log(e.text().slice(0, 110))
    })
    page.on('response', (r) => {
      if (r.status() >= 400)
        console.log(
          r.status(),
          new URL(r.url()).pathname.split('/').slice(0, 3).join('/'),
        )
    })
  }
  const start = await (await a.request.get(url + '/api/start')).json()
  expect(start.first).toBe(true)
  const pass = randomBytes(20).toString('hex')
  const button = (p: typeof a, name: string) =>
    p.getByRole('button', { name, exact: true }).first()
  const field = (p: typeof a, name: string) =>
    p.locator('input[name=' + name + ']')
  await a.goto(url)
  await expect(a.locator('h1')).toHaveText('Создать пространство')
  await a.evaluate(() => document.fonts.ready)
  await a.screenshot({ path: shots + '/entry.png' })
  await button(a, 'Китай').click()
  await button(a, 'Тёмная тема').click()
  await a.setViewportSize({ width: 390, height: 844 })
  await a.screenshot({ path: shots + '/entry-mobile.png', fullPage: true })
  await button(a, 'Без стекла').click()
  expect(
    await a
      .locator('.auth')
      .evaluate((el) => getComputedStyle(el).backdropFilter),
  ).toBe('none')
  await button(a, 'Без стекла').click()
  await button(a, 'Светлая тема').click()
  await button(a, 'Узбекистан').click()
  await a.setViewportSize({ width: 1440, height: 900 })
  await field(a, 'company').fill('AERIS · QA')
  await field(a, 'name').fill('Азиз')
  await button(a, 'Продолжить').click()
  await field(a, 'email').fill('wrong')
  await field(a, 'password').fill('short')
  await button(a, 'Назад').click()
  await button(a, 'Продолжить').click()
  await expect(field(a, 'email')).toBeFocused()
  await expect(field(a, 'email')).toHaveValue('wrong')
  await field(a, 'email').fill('office-a@example.invalid')
  await field(a, 'password').fill(pass)
  await button(a, 'Создать').click()
  await expect(a.locator('.desk')).toBeVisible()
  await a.screenshot({ path: shots + '/empty.png' })
  await button(a, 'Пригласить коллегу').click()
  await field(a, 'email').fill('office-b@example.invalid')
  await a.getByLabel('Офис', { exact: true }).selectOption('cn')
  await a.locator('dialog .primary').click()
  const invite = await a.locator('dialog input[readonly]').inputValue()
  await button(a, 'Закрыть').click()
  const other = await a.context().newPage()
  await other.goto(invite)
  await other.getByRole('button', { name: 'Остаться в аккаунте' }).click()
  await expect(other.locator('.desk')).toBeVisible()
  await other.close()
  await b.goto(invite)
  await expect(b.getByLabel('Часовой пояс')).toHaveValue('Asia/Shanghai')
  await button(b, 'Китай').click()
  await b.locator('.switchLang select').selectOption('zh')
  await field(b, 'name').fill('林悦')
  await field(b, 'email').fill('office-b@example.invalid')
  await field(b, 'password').fill(pass)
  await b.locator('form .primary').click()
  await expect(b.locator('.desk')).toBeVisible()
  await button(b, '发起聊天').click()
  await b.locator('dialog input[type=radio]').first().check()
  await b.locator('dialog .primary').click()
  await b.locator('textarea').fill('请把会议纪要发给我。')
  await b.locator('.composer .primary').click()
  await expect(a.locator('.items .item')).toBeVisible({ timeout: 8000 })
  await a.locator('.items .item').click()
  await expect(a.locator('.post')).toHaveCount(1)
  if (start.translation) {
    await expect(a.locator('.translated span')).toBeVisible({ timeout: 20000 })
    await a.locator('.translated').click()
    await expect(a.locator('.origin')).toHaveText('请把会议纪要发给我。')
  }
  await a.locator('textarea').fill('Отправлю после проверки.')
  await a.locator('.composer .primary').click()
  await expect(b.locator('.post')).toHaveCount(2, { timeout: 8000 })
  await b.locator('textarea').fill('谢谢你的帮助。')
  await b.locator('.composer .primary').click()
  await expect(a.locator('.post')).toHaveCount(3, { timeout: 8000 })
  if (start.translation)
    await expect(a.locator('.translated span')).toHaveCount(2, {
      timeout: 18000,
    })
  await a.locator('.roomHeader h2').waitFor()
  const contrast = async () => {
    const ratios = await a.locator('.bubble').evaluateAll((bubbles) => {
      function lum(color: string) {
        const channels = color
          .match(/[0-9]+/g)!
          .slice(0, 3)
          .map((v) => Number(v) / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        return (
          channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
        )
      }
      return bubbles.flatMap((el) => {
        const bg = lum(getComputedStyle(el).backgroundColor)
        return [
          ...el.querySelectorAll('.body,.translated,.topline strong'),
        ].map((child) => {
          const fg = lum(getComputedStyle(child).color)
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
        })
      })
    })
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
    console.log('Min message contrast', Math.min(...ratios).toFixed(2))
  }
  await contrast()
  await a.screenshot({ path: shots + '/uz.png' })
  await button(a, 'Настройки').click()
  await button(a, 'Тёмная тема').click()
  await button(a, 'Сохранить').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await contrast()
  await a.screenshot({ path: shots + '/uz-night.png' })
  await button(a, 'Настройки').click()
  await button(a, 'Светлая тема').click()
  await button(a, 'Сохранить').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await button(a, 'Настройки').click()
  await a
    .locator('dialog')
    .getByRole('button', { name: 'Китай', exact: true })
    .click()
  await button(a, 'Сохранить').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await contrast()
  await a.screenshot({ path: shots + '/cn.png' })
  await button(a, 'Настройки').click()
  await button(a, 'Тёмная тема').click()
  await button(a, 'Сохранить').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await contrast()
  for (const w of [1440, 1024, 768, 390, 320]) {
    await a.setViewportSize({ width: w, height: w > 700 ? 900 : 844 })
    await a.screenshot({ path: shots + '/night' + w + '.png' })
    expect(
      await a.evaluate(
        () =>
          document.body.scrollWidth <= innerWidth &&
          document.querySelector('.conversation')!.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy()
  }
  await a.locator('.post .topline button').first().click()
  await button(a, 'Создать задачу').click()
  const owner = a.locator('dialog select[name=owner]')
  await expect(owner).toHaveValue('')
  await owner.selectOption({ label: '林悦' })
  await a.locator('dialog input[type=datetime-local]').fill('2027-01-31T22:30')
  await expect(a.locator('dialog')).toContainText(/1 фев.*01:30/)
  await button(a, 'Сохранить').click()
  await expect(b.locator('.tags button')).toHaveCount(1, { timeout: 8000 })
  await button(a, 'Сведения').click()
  await button(a, 'Передача смены').click()
  await button(a, 'Передать смену').click()
  await a.locator('dialog textarea').fill('Проверка передачи')
  await button(a, 'Сохранить').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await button(b, '任务').click()
  await b
    .locator('.items .item')
    .filter({ hasText: 'Проверка передачи' })
    .click()
  await button(b, '接班').click()
  await expect(b.locator('dialog')).toContainText('已接班')
  await button(b, '关闭').click()
  await a.locator('input[type=file]').setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(b.locator('.file')).toBeVisible({ timeout: 10000 })
  await expect(b.locator('.file')).not.toContainText('文件检查中', {
    timeout: 65000,
  })
  console.log('File check:', await b.locator('.file').innerText())
  await a.locator('textarea').fill('输入法')
  await a
    .locator('textarea')
    .dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await expect(a.locator('textarea')).toHaveValue('输入法')
  await a.locator('textarea').fill('Повтор после разрыва')
  let lost = false
  await a.route('**/api/rooms/*/messages', async (route) => {
    if (lost) {
      await route.continue()
      return
    }
    lost = true
    await route.fetch()
    await route.abort('connectionfailed')
  })
  await a.locator('.composer .primary').click()
  await expect(button(a, 'Повторить')).toBeVisible()
  await button(a, 'Повторить').click()
  await expect(
    a.locator('.body').filter({ hasText: 'Повтор после разрыва' }),
  ).toHaveCount(1)
  await expect(button(a, 'Повторить')).toHaveCount(0)
  await a.setViewportSize({ width: 1280, height: 800 })
  await button(a, 'Настройки').click()
  await button(a, 'Безопасность').click()
  await button(a, 'Двухфакторная защита').click()
  const seed = await a.locator('dialog code').innerText()
  await field(a, 'code').fill(currentCode(seed))
  await button(a, 'Сохранить').click()
  await expect(a.locator('pre')).toBeVisible()
  await button(a, 'Закрыть').click()
  await button(a, 'Настройки').click()
  await button(a, 'Выйти').click()
  await field(a, 'email').fill('office-a@example.invalid')
  await field(a, 'password').fill(pass)
  await a.locator('form .primary').click()
  await field(a, 'code').fill(currentCode(seed))
  await a.locator('form .primary').click()
  await expect(a.locator('.desk')).toBeVisible()
  await checkAudit(a, b, url)
  expect(errors).toEqual([])
  await a.close()
  await b.close()
})
