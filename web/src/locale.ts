export const languages = {
  ru: 'Русский',
  uz: 'O‘zbekcha',
  zh: '简体中文',
  en: 'English',
}
export type Lang = keyof typeof languages
const rows = `stay|Остаться в аккаунте|Hisobda qolish|留在当前账号|Stay signed in
switchUser|Выйти и принять приглашение|Chiqish va taklifni qabul qilish|退出并接受邀请|Sign out and accept
signedAs|Вы вошли как|Hisobingiz|当前账号|Signed in as
switchHint|Для другого сотрудника откройте ссылку в приватном окне или выйдите из этого аккаунта.|Boshqa xodim uchun havolani maxfiy oynada oching yoki hisobdan chiqing.|请使用隐私窗口打开邀请链接，或退出当前账号。|For another colleague, open the link in a private window or sign out.
chooseOwner|Выберите ответственного|Mas’ulni tanlang|选择负责人|Choose an assignee
changedSource|Источник изменён. Откройте задачу заново из обновлённого сообщения.|Manba o‘zgardi. Yangilangan xabardan qayta oching.|原消息已更改，请重新创建任务。|The source changed. Start again from the updated message.
deletedSource|Сообщение удалено. Создать задачу нельзя.|Xabar o‘chirildi. Vazifa yaratib bo‘lmaydi.|原消息已删除，无法创建任务。|Source removed. Task creation is unavailable.
useOriginal|Из оригинала|Asl nusxadan|使用原文|Use original
useTranslation|Из перевода|Tarjimadan|使用译文|Use translation
nextDay|следующий день|keyingi kun|次日|next day
prevDay|предыдущий день|avvalgi kun|前一天|previous day
toLatest|К последним сообщениям|Oxirgi xabarlarga|最新消息|Jump to latest
toInput|К полю сообщения|Xabar yozishga|跳到输入框|Skip to composer
earlier|Предыдущие сообщения|Avvalgi xabarlar|更早的消息|Earlier messages
later|Следующие сообщения|Keyingi xabarlar|后续消息|Later messages
allRead|Всё прочитано|Hammasi o‘qilgan|全部已读|All caught up
allChats|Все чаты|Barcha suhbatlar|全部对话|All chats
clearSearch|Очистить поиск|Qidiruvni tozalash|清除搜索|Clear search
newFlight|Создать рейс|Reys yaratish|创建航班|Create flight
pickFlight|Выберите рейс|Reysni tanlang|选择航班|Choose a flight
noFlights|Пока нет рейсов|Reyslar yo‘q|暂无航班|No flights yet
flightHint|Сверьте дату и время вылета перед открытием чата.|Suhbatdan oldin sana va vaqtni tekshiring.|打开对话前请核对起飞日期和时间。|Check the departure date and time before opening a chat.
waitFlight|Здесь появятся рейсы, в которые вас добавят.|Sizga tegishli reyslar shu yerda ko‘rinadi.|已加入的航班会显示在这里。|Flights you join will appear here.
taskHint|Откройте меню сообщения и выберите «Создать задачу».|Xabar menyusidan «Vazifa yaratish»ni tanlang.|在消息菜单中选择创建任务。|Open a message menu and choose Create task.
peopleHint|Выберите коллегу, чтобы открыть профиль.|Profil uchun hamkasbni tanlang.|选择同事查看资料。|Select a colleague to see their profile.
checkMail|Проверьте формат почты.|Pochta manzilini tekshiring.|检查邮箱格式。|Check the email format.
signup|Создать пространство|Ish joyini yaratish|创建工作区|Create workspace
start|Объедините офисы авиакомпании для общения на разных языках.|Aviakompaniya ofislarini bitta chatda birlashtiring.|在同一个聊天空间连接各地办公室。|Bring your airline offices into one conversation.
join|Принять приглашение|Taklifni qabul qilish|接受邀请|Accept invitation
login|Войти в AERIS|AERIS tizimiga kirish|登录 AERIS|Sign in to AERIS
back|Назад|Orqaga|返回|Back
again|Войдите с рабочей почтой.|Ish elektron pochtangiz orqali kiring.|请使用工作邮箱登录。|Use your work email to continue.
email|Рабочая почта|Ish pochtasi|工作邮箱|Work email
org|Авиакомпания|Aviakompaniya|航空公司|Airline
name|Ваше имя|Ismingiz|您的姓名|Your name
passwordLabel|Пароль|Parol|密码|Password
password|Минимум 12 символов|Kamida 12 ta belgi|至少 12 个字符|At least 12 characters
continue|Продолжить|Davom etish|继续|Continue
create|Создать|Yaratish|创建|Create
credentials|Проверьте почту, пароль и код входа.|Pochta, parol va kodni tekshiring.|请检查邮箱、密码和验证码。|Check email, password and code.
invite|Приглашение недействительно. Запросите новую ссылку.|Yangi taklif havolasini so‘rang.|邀请无效，请申请新链接。|Request a new invitation link.
account|Проверьте адрес. Возможно, он уже занят.|Manzil band yoki noto‘g‘ri.|邮箱无效或已被使用。|Email is invalid or already used.
factor|Код приложения или восстановления|Ilova yoki tiklash kodi|验证或恢复码|Authenticator or recovery code
invalid|Проверьте заполненные поля.|Maydonlarni tekshiring.|请检查输入。|Check your input.
denied|Доступ закрыт|Ruxsat yo‘q|无权访问|Access denied
conflict|Данные изменились. Проверьте новую версию.|Ma’lumot yangilandi. Tekshiring.|数据已更新，请核对。|Data changed. Check the new version.
network|Нет связи с сервером|Server bilan aloqa yo‘q|无法连接服务器|Server unavailable
limit|Слишком много запросов. Подождите минуту.|Bir daqiqa kuting.|请求过多，请稍后重试。|Too many requests. Wait a minute.
day|Светлая тема|Yorug‘ mavzu|浅色|Light mode
night|Тёмная тема|Tungi mavzu|深色|Dark mode
solid|Без стекла|Shaffofliksiz|关闭透明度|Reduce transparency
country|Оформление|Dizayn|主题|Appearance
uz|Узбекистан|O‘zbekiston|乌兹别克斯坦|Uzbekistan
cn|Китай|Xitoy|中国|China
sky|Небо|Osmon|天空|Sky
tas|Ташкент|Toshkent|塔什干|Tashkent
pek|Пекин|Pekin|北京|Beijing
chats|Чаты|Chatlar|聊天|Chats
flights|Рейсы|Reyslar|航班|Flights
tasks|Задачи|Vazifalar|任务|Tasks
people|Люди|Xodimlar|联系人|People
prefs|Настройки|Sozlamalar|设置|Settings
zone|Часовой пояс|Vaqt mintaqasi|时区|Time zone
ui|Язык интерфейса|Interfeys tili|界面语言|Interface language
target|Язык перевода|Tarjima tili|翻译语言|Translate into
save|Сохранить|Saqlash|保存|Save
close|Закрыть|Yopish|关闭|Close
logout|Выйти|Chiqish|退出|Sign out
inviteBtn|Пригласить коллегу|Hamkasbni taklif etish|邀请同事|Invite colleague
link|Ссылка на 24 часа. Передайте её адресату лично.|Havola 24 soat amal qiladi. Uni shaxsan yuboring.|链接 24 小时内有效，请私下发送。|Share this 24-hour link privately with its recipient.
copy|Скопировать|Nusxalash|复制|Copy
copied|Скопировано|Nusxalandi|已复制|Copied
office|Офис|Ofis|办公室|Office
role|Роль|Rol|角色|Role
staff|Сотрудник|Xodim|员工|Employee
coordinator|Координатор|Muvofiqlashtiruvchi|协调员|Coordinator
admin|Администратор|Administrator|管理员|Admin
disable|Отключить доступ|Kirishni yopish|停用账号|Disable access
welcome|Команда начинается здесь|Jamoa shu yerdan boshlanadi|从这里组建团队|Build your team
welcomeText|Пригласите коллегу по рабочей почте, чтобы начать первую беседу.|Suhbat uchun hamkasbingizni taklif qiling.|邀请同事，开始第一次对话。|Invite a colleague to start your first conversation.
choose|Выберите беседу|Suhbatni tanlang|选择对话|Choose a conversation
search|Поиск|Qidirish|搜索|Search
empty|Здесь пока пусто|Hozircha bo‘sh|暂无内容|Nothing here yet
none|Совпадений нет|Natija yo‘q|无匹配项|No matches
new|Начать чат|Suhbatni boshlash|发起聊天|Start chat
type|Тип беседы|Suhbat turi|聊天类型|Chat type
direct|Личный чат|Shaxsiy chat|私聊|Direct message
group|Группа|Guruh|群组|Group
channel|Канал|Kanal|频道|Channel
flight|Рейс|Reys|航班|Flight
route|Маршрут|Yo‘nalish|航线|Route
title|Название|Nomi|名称|Name
depart|Вылет|Uchish|起飞|Departure
members|Участники|Ishtirokchilar|成员|Members
all|Все|Hammasi|全部|All
unread|Непрочитанные|O‘qilmagan|未读|Unread
pinned|Закреплено|Mahkamlangan|置顶|Pinned
pin|Закрепить|Mahkamlash|置顶|Pin
unpin|Открепить|Ajratish|取消置顶|Unpin
details|Сведения|Tafsilotlar|详情|Details
message|Сообщение|Xabar|消息|Message
first|Напишите первое сообщение|Birinchi xabarni yozing|发送第一条消息|Send the first message
send|Отправить|Yuborish|发送|Send
sent|Отправлено|Yuborildi|已发送|Sent
received|Доставлено|Yetkazildi|已送达|Delivered
read|Прочитано|O‘qildi|已读|Read
pending|В очереди|Navbatda|排队中|Queued
retry|Повторить|Qayta urinish|重试|Retry
failed|Не отправлено|Yuborilmadi|发送失败|Not sent
important|Важное сообщение|Muhim xabar|重要消息|Important
ack|Ознакомился|Tanishdim|已确认阅读|Acknowledge
reply|Ответить|Javob berish|回复|Reply
edit|Изменить|Tahrirlash|编辑|Edit
edited|Изменено|Tahrirlangan|已编辑|Edited
remove|Удалить|O‘chirish|删除|Delete
removed|Сообщение удалено|Xabar o‘chirildi|消息已删除|Message deleted
like|Нравится|Yoqdi|赞|Like
more|Действия|Amallar|操作|Actions
confirm|Подтвердить действие?|Tasdiqlaysizmi?|确认操作？|Confirm action?
translation|Машинный перевод|Avtomatik tarjima|机器翻译|Machine translation
translate|Перевести|Tarjima qilish|翻译|Translate
original|Показать оригинал|Aslini ko‘rsatish|查看原文|Show original
hide|Скрыть оригинал|Aslini yashirish|隐藏原文|Hide original
waiting|Переводим…|Tarjima qilinmoqda…|翻译中…|Translating…
unavailable|Перевод недоступен|Tarjima mavjud emas|翻译不可用|Translation unavailable
auto|Автоматически|Avtomatik|自动|Automatic
manual|По нажатию|Bosilganda|点击翻译|On demand
off|Только оригинал|Faqat asl matn|仅原文|Original only
phrase|Словарь компании|Kompaniya lug‘ati|公司词典|Company dictionary
source|Оригинал|Asl matn|原文|Original
value|Перевод|Tarjima|译文|Translation
mute|Без звука|Ovozsiz|静音|Mute
open|Открыта|Ochiq|待处理|Open
doing|В работе|Jarayonda|处理中|In progress
done|Готово|Tayyor|已完成|Done
addTask|Создать задачу|Vazifa yaratish|创建任务|Create task
owner|Ответственный|Mas’ul|负责人|Assignee
due|Срок|Muddat|截止日期|Due
security|Безопасность|Xavfsizlik|安全|Security
sessions|Устройства|Qurilmalar|设备|Devices
mfa|Двухфакторная защита|Ikki bosqichli himoya|双重验证|Two-factor authentication
secret|Добавьте ключ в приложение-аутентификатор и введите код.|Kalitni autentifikatorga kiriting va kodni yozing.|将密钥添加到验证器，然后输入验证码。|Add the key to your authenticator, then enter the code.
recovery|Сохраните одноразовые коды восстановления.|Tiklash kodlarini saqlang.|保存一次性恢复码。|Save these single-use recovery codes.
show|Показать пароль|Parolni ko‘rsatish|显示密码|Show password
you|Вы|Siz|您|You
today|Сегодня|Bugun|今天|Today
notSaved|Не удалось сохранить|Saqlanmadi|保存失败|Could not save
audit|Журнал доступа|Kirish jurnali|访问记录|Access log
membership|Состав беседы|Chat a’zolari|成员变更|Membership
leave|Выйти из группы|Guruhdan chiqish|退出群聊|Leave group
muteOn|Уведомления выключены|Bildirishnomalar o‘chirilgan|已静音|Muted
roleChange|Изменить роль|Rolni o‘zgartirish|更改角色|Change role
verify|Сверьте с оригиналом|Asl matn bilan solishtiring|请核对原文|Check the original
attach|Прикрепить файл|Fayl biriktirish|添加附件|Attach file
format|PDF, JPG или PNG до 20 МБ|PDF, JPG yoki PNG 20 MB gacha|PDF、JPG 或 PNG，上限 20 MB|PDF, JPG or PNG up to 20 MB
checking|Идёт проверка файла|Fayl tekshirilmoqda|文件检查中|Scanning file
blocked|Файл в карантине. Проверка не пройдена.|Fayl karantinda.|文件未通过检查，已隔离。|File quarantined. Scan not passed.
clean|Скачать|Yuklab olish|下载|Download
shift|Передать смену|Smenani topshirish|交班|Hand over shift
shifts|Передача смены|Smena almashinuvi|交接班|Shift handover
accept|Принять смену|Smenani qabul qilish|接班|Accept shift
accepted|Смена принята|Smena qabul qilindi|已接班|Shift accepted
comment|Комментарий|Izoh|备注|Comment
manualEntry|Введено вручную|Qo‘lda kiritilgan|手动录入|Manual entry
readonly|Публикует только владелец канала|Faqat egasi yozishi mumkin|仅频道所有者可发布|Only the channel owner can post`
const values: Record<string, string[]> = {}
for (const row of rows.split('\n')) {
  const [key, ...texts] = row.split('|')
  values[key] = texts
}
export function localize(lang: Lang) {
  return (key: string) =>
    values[key]?.[Object.keys(languages).indexOf(lang)] ?? key
}
export type T = ReturnType<typeof localize>
