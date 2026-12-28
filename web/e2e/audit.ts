import { expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { Home, Room } from '../src/api'

// Run after the two accounts have been created by the isolated pilot test.
export async function checkAudit(a: Page, b: Page, url: string) {
  async function post(page: Page, path: string, data: object) {
    const response = await page.request.post(url + '/api/' + path, {
      data,
      headers: { 'X-Aeris': '1' },
    })
    expect(response.ok()).toBeTruthy()
    return response.status() === 204 ? undefined : response.json()
  }
  const home = async (page: Page): Promise<Home> =>
    (await page.request.get(url + '/api/home')).json()
  const button = (name: string) =>
    a.getByRole('button', { name, exact: true }).first()
  const person = (await home(b)).me
  const self = (await home(a)).me
  expect(person.zone).toBe('Asia/Shanghai')
  const prefs = button('Настройки')
  await prefs.focus()
  await a.keyboard.press('Enter')
  await expect(a.locator('dialog')).toBeVisible()
  await a.keyboard.press('Escape')
  await expect(prefs).toBeFocused()
  const flight = {
    kind: 'flight',
    title: 'QA 110',
    route: 'TAS-PEK',
    people: [person.id],
  }
  for (const day of ['01', '02'])
    await post(a, 'rooms', {
      ...flight,
      departure: '2027-02-' + day + 'T05:00:00Z',
    })
  await a.reload()
  await button('Рейсы').click()
  await expect(button('Создать рейс')).toBeVisible()
  await expect(a.locator('.flightRow')).toHaveCount(2)
  await a.fill('.inbox input', '02/02/2027')
  await expect(a.locator('.flightRow')).toHaveCount(1)
  await a.click('.flightRow')
  await expect(a.locator('.depart')).toContainText('2 фев')
  const current = async (): Promise<Room> =>
    (await home(a)).rooms.find((r) => r.departure?.startsWith('2027-02-02'))!
  const id = (await current()).id
  const send = (text: string) =>
    post(b, 'rooms/' + id + '/messages', {
      text,
      key: randomUUID(),
      important: true,
    })
  await a.setViewportSize({ width: 320, height: 420 })
  await button('Сведения').click()
  const note = await send('Документы смены')
  await expect(a.locator('.post')).toHaveCount(1)
  await expect(a.locator('dialog')).toBeVisible()
  expect((await current()).options.seen).toBe(0)
  await a.keyboard.press('Escape')
  await expect.poll(async () => (await current()).options.seen).toBe(1)
  await a.click('.topline button')
  await button('Создать задачу').click()
  await a.fill('dialog [name=title]', 'Свой текст')
  await post(b, 'notes/' + note.id, { kind: 'remove', revision: 1 })
  await expect(a.locator('dialog [role=alert]')).toContainText('удалено')
  await expect(a.locator('dialog .primary')).toBeDisabled()
  await expect(a.locator('dialog [name=title]')).toHaveValue('Свой текст')
  await a.keyboard.press('Escape')
  await a.click('.mobileBack')
  await expect(a.locator('.flightRow')).toBeFocused()
  await button('Чаты').click()
  const room = await post(b, 'rooms', {
    kind: 'channel',
    title: 'Updates',
    people: [self.id],
  })
  await post(b, 'rooms/' + room.id + '/messages', {
    key: randomUUID(),
    text: 'Announcements',
  })
  await a.locator('.items .item').filter({ hasText: 'Updates' }).click()
  await a.click('.topline button')
  await expect(a.locator('dialog')).toBeVisible()
  await expect(button('Ответить')).toHaveCount(0)
  await expect(a.locator('.composer')).toHaveCount(0)
}
